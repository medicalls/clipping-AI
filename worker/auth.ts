import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { queue, send } from "./email";
import { count, DAY, isLang, limit, now, Oops, randomId, sha256, site, type App, type C, type User } from "./lib";

const COOKIE = "lc_session";
const LIFE = 60 * DAY;
export const auth = new Hono<App>();

export async function currentUser(c: C): Promise<User | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const user = await c.env.DB.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?").bind(await sha256(token), now()).first<User>();
  return user && { ...user, admin: isAdmin(c, user.email) };
}

// Read from ADMIN_EMAILS on every request, so removing an address there takes effect at once.
const isAdmin = (c: C, email: string) => ((c.env.ADMIN_EMAILS ?? "").toLowerCase().split(/[,\s]+/).includes(email) ? 1 : 0);

const secure = (c: C) => new URL(site(c)).protocol === "https:";

async function signIn(c: C, email: string, extra: { name?: string; ref?: string; source?: string; lang?: string }) {
  const { DB } = c.env;
  let user = await DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<User>();
  const isNew = !user;
  if (!user) {
    const inviter = extra.ref ? await DB.prepare("SELECT id FROM users WHERE referral_code = ?").bind(extra.ref).first<{ id: string }>() : null;
    const id = randomId();
    await DB.prepare("INSERT OR IGNORE INTO users (id, email, name, created_at, seen_at, referral_code, referred_by, source, lang) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(id, email, extra.name ?? "", now(), now(), randomId(4), inviter?.id ?? null, extra.source?.slice(0, 60) ?? null, isLang(extra.lang) ? extra.lang : "en").run();
    user = (await DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<User>())!;
    await queue(c.env, site(c), "welcome", user, {}, 2 * 60_000);
    await count(c.env, "signup");
  }
  await DB.prepare("UPDATE users SET seen_at = ? WHERE id = ?").bind(now(), user.id).run();
  const token = randomId(32);
  await DB.prepare("INSERT INTO sessions (hash, user_id, expires_at) VALUES (?,?,?)").bind(await sha256(token), user.id, now() + LIFE).run();
  setCookie(c, COOKIE, token, { httpOnly: true, secure: secure(c), sameSite: "Lax", path: "/", maxAge: LIFE / 1000 });
  return { isNew };
}

const address = (v: unknown) => {
  const email = String(v ?? "").trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) throw new Oops(400, "Check the email address. It should look like name@example.com.");
  return email;
};

auth.post("/code", async (c) => {
  const body = await c.req.json<Record<string, any>>();
  const email = address(body.email);
  await limit(c, "code-ip", 20, 3600);
  await limit(c, "code-email", 5, 3600, email);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  await c.env.DB.prepare("INSERT INTO codes (email, hash, tries, expires_at) VALUES (?,?,0,?) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, tries = 0, expires_at = excluded.expires_at")
    .bind(email, await sha256(`${email}:${code}`), now() + 10 * 60_000).run();
  if (c.env.DEV && ["localhost", "127.0.0.1"].includes(new URL(c.req.url).hostname)) return c.json({ ok: true, code }); // never on a public address, even if DEV is set there by mistake
  const id = await queue(c.env, site(c), "code", { id: null, email, lang: body.lang }, { code });
  const sent = await send(c.env, id!);
  await c.env.DB.prepare("DELETE FROM emails WHERE id = ?").bind(id).run(); // never keep a code
  if (!sent) throw new Oops(503, "We couldn't send the email. Try again in a minute, or use Google.");
  return c.json({ ok: true });
});

auth.post("/verify", async (c) => {
  const body = await c.req.json<Record<string, any>>();
  const email = address(body.email);
  await limit(c, "verify-ip", 40, 3600);
  // Counting the try before checking it means parallel guesses can't slip past the limit.
  const row = await c.env.DB.prepare("UPDATE codes SET tries = tries + 1 WHERE email = ? AND expires_at > ? AND tries < 5 RETURNING hash").bind(email, now()).first<{ hash: string }>();
  if (!row) throw new Oops(400, "This code has expired. Ask for a new one.");
  if (row.hash !== (await sha256(`${email}:${String(body.code ?? "").replace(/\D/g, "")}`))) throw new Oops(400, "That code doesn't match. Check the latest email.");
  await c.env.DB.prepare("DELETE FROM codes WHERE email = ?").bind(email).run();
  return c.json({ ok: true, ...(await signIn(c, email, { ref: body.ref, source: body.source, lang: body.lang })) });
});

auth.get("/google", async (c) => {
  if (!c.env.GOOGLE_CLIENT_ID) throw new Oops(503, "Google sign-in isn't set up yet.");
  const state = randomId(), verifier = randomId(32);
  const next = safePath(c.req.query("next"));
  setCookie(c, "lc_google", JSON.stringify({ state, verifier, next, ref: c.req.query("ref") ?? "", source: c.req.query("source") ?? "", lang: c.req.query("lang") ?? "" }), { httpOnly: true, secure: secure(c), sameSite: "Lax", path: "/api/auth", maxAge: 600 });
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const q = new URLSearchParams({ client_id: c.env.GOOGLE_CLIENT_ID, redirect_uri: `${site(c)}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
});

auth.get("/google/callback", async (c) => {
  const saved = JSON.parse(getCookie(c, "lc_google") || "null");
  deleteCookie(c, "lc_google", { path: "/api/auth" });
  if (!saved || saved.state !== c.req.query("state") || !c.req.query("code")) return c.redirect(`${saved?.next.match(/^\/(fr|ar)(?=\/)/)?.[0] ?? ""}/login?error=google`);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: c.env.GOOGLE_CLIENT_ID!, client_secret: c.env.GOOGLE_CLIENT_SECRET!, code: c.req.query("code")!, code_verifier: saved.verifier, grant_type: "authorization_code", redirect_uri: `${site(c)}/api/auth/google/callback` }),
  });
  if (!res.ok) console.error("google sign-in", res.status, (await res.text()).slice(0, 300)); // Google's reason, such as a wrong secret
  if (!res.ok) return c.redirect(`${saved?.next.match(/^\/(fr|ar)(?=\/)/)?.[0] ?? ""}/login?error=google`);
  // The token came straight from Google over TLS, so its claims can be read without checking the signature again.
  const { id_token } = await res.json<{ id_token: string }>();
  const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0))));
  if (claims.aud !== c.env.GOOGLE_CLIENT_ID || !claims.email_verified) return c.redirect(`${saved?.next.match(/^\/(fr|ar)(?=\/)/)?.[0] ?? ""}/login?error=google`);
  await signIn(c, String(claims.email).toLowerCase(), { name: claims.given_name ?? claims.name, ref: saved.ref, source: saved.source, lang: saved.lang });
  return c.redirect(saved.next);
});

export const safePath = (p?: string) => (p && /^\/(?![\/\\])[\w\-/?=&%.]*$/.test(p) ? p : "/studio");

auth.post("/signout", async (c) => {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE hash = ?").bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: "/" });
  return c.json({ ok: true });
});
