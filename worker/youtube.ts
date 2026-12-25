import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { YOUTUBE } from "../lib/plans";
import { limit, lock, need, now, Oops, randomId, site, unlock, type App, type Env } from "./lib";

// Videos go from the customer's browser straight to YouTube. This server only holds the permission, encrypted, and hands out one-hour keys.
export const youtube = new Hono<App>();
export const youtubeOn = (env: Env) => (YOUTUBE || env.YOUTUBE === "1") && !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly";
const google = (env: Env, path: string, body: Record<string, string>) => fetch(`${env.GOOGLE_API || "https://oauth2.googleapis.com"}/${path}`, { method: "POST", body: new URLSearchParams(body) });

youtube.get("/connect", async (c) => {
  need(c);
  if (!youtubeOn(c.env)) throw new Oops(503, "YouTube isn't connected to Loudcut yet. Download the videos and post them yourself for now.");
  const state = randomId();
  setCookie(c, "lc_youtube", state, { httpOnly: true, secure: site(c).startsWith("https:"), sameSite: "Lax", path: "/api/youtube", maxAge: 600 });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: c.env.GOOGLE_CLIENT_ID!, redirect_uri: `${site(c)}/api/youtube/callback`, response_type: "code", scope: SCOPES, state, access_type: "offline", prompt: "consent", include_granted_scopes: "false" })}`);
});

youtube.get("/callback", async (c) => {
  const user = need(c), saved = getCookie(c, "lc_youtube"), back = user.lang === "en" ? "" : `/${user.lang}`;
  deleteCookie(c, "lc_youtube", { path: "/api/youtube" });
  const fail = () => c.redirect(`${back}/signed-in?youtube=failed`);
  if (!saved || saved !== c.req.query("state") || !c.req.query("code")) return fail();
  const res = await google(c.env, "token", { client_id: c.env.GOOGLE_CLIENT_ID!, client_secret: c.env.GOOGLE_CLIENT_SECRET!, code: c.req.query("code")!, grant_type: "authorization_code", redirect_uri: `${site(c)}/api/youtube/callback` });
  if (!res.ok) return fail();
  const t = await res.json<{ access_token: string; refresh_token?: string }>();
  const mine = await fetch(`${c.env.GOOGLE_API || "https://www.googleapis.com"}/youtube/v3/channels?part=snippet&mine=true`, { headers: { authorization: `Bearer ${t.access_token}` } });
  const channel = mine.ok ? (await mine.json<any>()).items?.[0] : null;
  if (!channel || !t.refresh_token) return fail();
  await c.env.DB.prepare("INSERT INTO channels (id, user_id, network, remote_id, title, secret, created_at) VALUES (?,?,'youtube',?,?,?,?) ON CONFLICT(user_id, network, remote_id) DO UPDATE SET title = excluded.title, secret = excluded.secret, broken = 0")
    .bind(randomId(8), user.id, channel.id, String(channel.snippet?.title ?? "YouTube").slice(0, 100), await lock(c.env, t.refresh_token), now()).run();
  return c.redirect(`${back}/signed-in?youtube=1`);
});

youtube.post("/token", async (c) => {
  const user = need(c);
  await limit(c, "youtube", 120, 3600, user.id);
  const { channel } = await c.req.json<{ channel: string }>();
  const row = await c.env.DB.prepare("SELECT id, secret FROM channels WHERE id = ? AND user_id = ?").bind(String(channel), user.id).first<{ id: string; secret: string }>();
  if (!row) throw new Oops(404, "Connect your YouTube channel first.", "channel");
  const res = await google(c.env, "token", { client_id: c.env.GOOGLE_CLIENT_ID!, client_secret: c.env.GOOGLE_CLIENT_SECRET!, refresh_token: await unlock(c.env, row.secret), grant_type: "refresh_token" });
  if (!res.ok) {
    if (res.status === 400) await c.env.DB.prepare("UPDATE channels SET broken = 1 WHERE id = ?").bind(row.id).run();
    throw new Oops(409, "YouTube asks you to connect your channel again.", "channel");
  }
  return c.json({ token: (await res.json<{ access_token: string }>()).access_token });
});

youtube.post("/disconnect", async (c) => {
  const user = need(c), { channel } = await c.req.json<{ channel: string }>();
  const row = await c.env.DB.prepare("SELECT id, secret FROM channels WHERE id = ? AND user_id = ?").bind(String(channel), user.id).first<{ id: string; secret: string }>();
  if (!row) throw new Oops(404, "There's nothing here.");
  await google(c.env, "revoke", { token: await unlock(c.env, row.secret) }).catch(() => {}); // forgetting it here matters more than Google's answer
  await c.env.DB.prepare("DELETE FROM channels WHERE id = ?").bind(row.id).run();
  return c.json({ ok: true });
});
