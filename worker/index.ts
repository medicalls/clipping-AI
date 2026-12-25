import { Hono } from "hono";
import { BRAND, PLANS, type Kind } from "../lib/plans";
import { admin } from "./admin";
import { ai } from "./ai";
import { auth, currentUser } from "./auth";
import { billing, catalog, provider, webhook } from "./billing";
import { emailRound, queue, signature } from "./email";
import { count, isLang, launchLeft, limit, month, msg, need, now, Oops, setting, site, saveSetting, standing, type App, type Env } from "./lib";
import { pilots } from "./pilot";
import { listTrends, refreshTrends } from "./trends";
import { youtube, youtubeOn } from "./youtube";

const app = new Hono<App>().basePath("/api");

app.onError((e, c) => {
  if (e instanceof Oops) return c.json({ error: e.message, code: e.code }, e.status);
  if (e instanceof SyntaxError) return c.json({ error: "That request couldn't be read." }, 400);
  console.error(e);
  return c.json({ error: "Something broke on our side. Try again in a minute." }, 500);
});
app.notFound((c) => c.json({ error: "There's nothing here." }, 404));

app.route("/webhooks", webhook); // signed by the sender, so it skips the browser checks below

app.use("*", async (c, next) => {
  // Browsers attach Origin to every cross-site write, so a mismatch means the request came from another site.
  if (!["GET", "HEAD"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    if (origin && ![new URL(c.req.url).origin, site(c)].includes(origin)) throw new Oops(403, "Open Loudcut directly and try again.");
    if (Number(c.req.header("content-length") ?? 0) > 1_000_000) throw new Oops(400, "That's too much data to send at once.");
  }
  c.set("user", await currentUser(c));
  await next();
  c.header("cache-control", c.res.headers.get("cache-control") ?? "no-store");
});

app.route("/auth", auth);
app.route("/ai", ai);
app.route("/billing", billing);
app.route("/admin", admin);
app.route("/pilots", pilots);
app.route("/youtube", youtube);

app.get("/config", async (c) => c.json({
  google: !!c.env.GOOGLE_CLIENT_ID, email: !!(c.env.DEV || (c.env.RESEND_API_KEY && c.env.EMAIL_FROM)), stock: !!c.env.PEXELS_API_KEY,
  billing: !!(await catalog(c.env)) && provider.ready(c.env), launch: await launchLeft(c.env), youtube: youtubeOn(c.env), pictures: !!(c.env.AI || c.env.PICTURE_URL),
}));

app.get("/me", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ user: null });
  const s = await standing(c.env, user);
  return c.json({
    user: { id: user.id, email: user.email, name: user.name, admin: !!user.admin, profile: JSON.parse(user.profile), referral: user.referral_code, tips: !!user.tips, lang: user.lang },
    plan: s.plan, comped: !!user.comp_plan, clips: s.clips, topics: s.topics, ads: s.ads, pictures: s.pictures, referrals: s.referrals,
    subscription: s.sub && { plan: s.sub.plan, interval: s.sub.interval, status: s.sub.status, amount: s.sub.amount, periodEnd: s.sub.period_end, canceling: !!s.sub.canceling, half: !!s.sub.founding && now() < s.sub.started_at + 28 * 86_400_000 },
  });
});

app.patch("/me", async (c) => {
  const user = need(c);
  const body = await c.req.json<{ name?: string; topics?: string; tips?: boolean; lang?: string; kits?: unknown[] }>();
  const profile = JSON.parse(user.profile);
  if (typeof body.topics === "string") profile.topics = body.topics.slice(0, 400);
  if (Array.isArray(body.kits)) {
    const { plan } = await standing(c.env, user);
    if (body.kits.length > PLANS[plan].brandKits) throw new Oops(402, PLANS[plan].brandKits ? "Your plan has no room for another brand kit. Pro has 20." : "Brand kits are part of the paid plans.", "upgrade");
    profile.kits = body.kits.map((k: any) => ({
      id: String(k.id).slice(0, 40), name: String(k.name ?? "").slice(0, 40), accent: /^#[0-9a-f]{6}$/i.test(k.accent) ? k.accent : "#FFE14A",
      captions: ["loud", "clean", "karaoke", "single", "boxed"].includes(k.captions) ? k.captions : "loud",
      logo: typeof k.logo === "string" && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(k.logo) && k.logo.length < 90_000 ? k.logo : null,
    }));
  }
  const packed = JSON.stringify(profile);
  if (packed.length > 900_000) throw new Oops(400, "Your logos are too large together. Use smaller images.");
  await c.env.DB.prepare("UPDATE users SET name = ?, tips = ?, lang = ?, profile = ? WHERE id = ?")
    .bind(typeof body.name === "string" ? body.name.slice(0, 80) : user.name, typeof body.tips === "boolean" ? Number(body.tips) : user.tips, isLang(body.lang) ? body.lang : user.lang, packed, user.id).run();
  return c.json({ ok: true });
});

app.delete("/me", async (c) => {
  const user = need(c);
  const s = await standing(c.env, user);
  if (s.sub && !s.sub.canceling) throw new Oops(409, "Cancel your plan first, so you aren't charged again. Then delete the account.");
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM emails WHERE user_id = ?").bind(user.id), c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    ...["posts", "pilots", "channels"].map((t) => c.env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id)),
    c.env.DB.prepare("DELETE FROM exports WHERE user_id = ?").bind(user.id), c.env.DB.prepare("DELETE FROM subscriptions WHERE user_id = ?").bind(user.id),
    c.env.DB.prepare("UPDATE payments SET user_id = NULL WHERE user_id = ?").bind(user.id), c.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  return c.json({ ok: true });
});

/** Asked before each export. The same clip exported again in the same month is free. */
app.post("/exports", async (c) => {
  const user = need(c);
  const { kind, key } = await c.req.json<{ kind: Kind; key: string }>();
  if (!["clip", "topic", "ad"].includes(kind) || typeof key !== "string" || !key || key.length > 120) throw new Oops(400, "This clip can't be exported.");
  const s = await standing(c.env, user);
  const of = { clip: "clips", topic: "topics", ad: "ads" } as const, allowance = s[of[kind]];
  // One statement checks and records, so parallel requests can't go past the limit.
  const done = await c.env.DB.prepare(
    `INSERT INTO exports (user_id, month, kind, key, created_at) SELECT ?1, ?2, ?3, ?4, ?5
     WHERE EXISTS (SELECT 1 FROM exports WHERE user_id = ?1 AND month = ?2 AND kind = ?3 AND key = ?4) OR (SELECT COUNT(*) FROM exports WHERE user_id = ?1 AND month = ?2 AND kind = ?3) < ?6
     ON CONFLICT DO UPDATE SET created_at = created_at RETURNING key`).bind(user.id, month(), kind, key, now(), allowance.limit).first();
  if (!done) {
    const { limit: max } = allowance;
    throw new Oops(402, kind === "clip"
      ? s.plan === "free" ? msg("You've used your {n} free exports for this month.", { n: max }) : msg("You've reached this month's fair-use limit of {n}. Write to us if you need more.", { n: max })
      : kind === "topic" ? msg("You've used this month's topic videos: {n} of {n}.", { n: max }) : msg("You've used this month's product ads: {n} of {n}.", { n: max }), "limit");
  }
  const after = await standing(c.env, user);
  const usage = after[of[kind]];
  if (kind === "clip" && s.plan === "free" && usage.used >= usage.limit && s.clips.used < usage.limit) await queue(c.env, site(c), "limit", user, { link: `${site(c)}/?ref=${user.referral_code}` }, 10 * 60_000);
  if (kind === "clip" && s.plan === "free" && usage.used === usage.limit - 1 && s.clips.used < usage.used) await queue(c.env, site(c), "left", user, { used: usage.used }, 10 * 60_000);
  if (usage.used > allowance.used) await count(c.env, `export-${kind}`);
  return c.json({ watermark: PLANS[s.plan].watermark, used: usage.used, limit: usage.limit });
});

app.get("/trends", async (c) => {
  const user = c.get("user");
  const plan = user ? (await standing(c.env, user)).plan : "free";
  const all = await listTrends(c.env);
  return c.json({ trends: PLANS[plan].trends ? all : all.slice(0, 6), more: PLANS[plan].trends ? 0 : Math.max(0, all.length - 6) });
});

const EVENTS = new Set(["visit", "video", "found", "demo", "topic", "pricing", "dub", "ad", "pilot"]);
app.post("/event", async (c) => {
  await limit(c, "event", 200, 3600);
  const { name } = await c.req.json<{ name: string }>();
  if (EVENTS.has(name)) await count(c.env, name);
  return c.json({ ok: true });
});

app.on(["GET", "POST"], "/unsubscribe", async (c) => {
  const u = c.req.query("u") ?? "";
  if (c.req.query("k") !== (await signature(c.env, u))) throw new Oops(400, "This link is incomplete. Use the one in the email.");
  await c.env.DB.prepare("UPDATE users SET tips = 0 WHERE id = ?").bind(u).run();
  const row = await c.env.DB.prepare("SELECT lang FROM users WHERE id = ?").bind(u).first<{ lang: string }>();
  return c.redirect(`${row && row.lang !== "en" ? `/${row.lang}` : ""}/unsubscribed`);
});

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => (new URL(req.url).pathname.startsWith("/api/") ? app.fetch(req, env, ctx) : env.ASSETS.fetch(req)),
  async scheduled(_: ScheduledController, env: Env) {
    const home = (env.SITE_URL || BRAND.site).replace(/\/$/, "");
    if (now() - Number((await setting(env, "trends_at")) ?? 0) > 3 * 3_600_000 && (await refreshTrends(env))) await saveSetting(env, "trends_at", String(now()));
    await emailRound(env, home);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM counters WHERE expires_at < ?").bind(now()), env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()),
      env.DB.prepare("DELETE FROM codes WHERE expires_at < ?").bind(now()), env.DB.prepare("DELETE FROM webhooks WHERE received_at < ?").bind(now() - 60 * 86_400_000),
    ]);
  },
};

