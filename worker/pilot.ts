import { Hono } from "hono";
import { PLANS } from "../lib/plans";
import { nextSlot } from "../lib/slots";
import { str, writeScript } from "./ai";
import { limit, msg, need, now, Oops, randomId, standing, type App } from "./lib";
import { trendTitles } from "./trends";
import { youtubeOn } from "./youtube";

export const pilots = new Hono<App>();
export type PilotConfig = {
  topic: string; angle: string; trends: boolean; lang: string; seconds: number; every: number; from: number; to: number; zone: string; start: number;
  network: "youtube" | "tiktok" | "instagram"; channel: string; approve: boolean; voice: string; captions: string; aspect: string; music: string; accent: string; mute?: boolean;
};
const pick = <T,>(v: unknown, list: readonly T[], or: T) => (list.includes(v as T) ? (v as T) : or);
const between = (v: unknown, a: number, b: number, or: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, Math.round(n))) : or; };

export function clean(c: any, everyHours: number): PilotConfig {
  let zone = "UTC"; try { new Intl.DateTimeFormat("en", { timeZone: String(c.zone) }); zone = String(c.zone); } catch { /* unknown zone */ }
  return {
    topic: str(c.topic, 300), angle: str(c.angle, 300), trends: !!c.trends, lang: /^[a-z]{2}$/.test(c.lang) ? c.lang : "en", seconds: between(c.seconds, 15, 300, 35), every: between(c.every, everyHours, 336, 24),
    from: between(c.from, 0, 23, 8), to: between(c.to, 1, 24, 22), zone, start: between(c.start, 0, 4e12, 0), network: pick(c.network, ["youtube", "tiktok", "instagram"] as const, "youtube"), channel: str(c.channel, 40), approve: c.approve !== false,
    voice: /^[FM][1-5]$/.test(c.voice) ? c.voice : "F1", captions: pick(c.captions, ["loud", "clean", "karaoke", "single", "boxed", "none"] as const, "loud"), aspect: pick(c.aspect, ["9:16", "4:5", "1:1", "16:9"] as const, "9:16"),
    music: pick(c.music, ["none", "bounce", "calm", "drive"] as const, "none"), accent: /^#[0-9a-f]{6}$/i.test(c.accent) ? c.accent : "#FFE14A",
  };
}

pilots.get("/", async (c) => {
  const user = need(c), { DB } = c.env;
  const [list, posts, channels] = await Promise.all([
    DB.prepare("SELECT id, name, config FROM pilots WHERE user_id = ? ORDER BY created_at").bind(user.id).all<{ id: string; name: string; config: string }>(),
    DB.prepare("SELECT id, pilot_id pilot, at, status, title, post, scenes, url FROM posts WHERE user_id = ? AND at > ? ORDER BY at LIMIT 400").bind(user.id, now() - 14 * 86_400_000).all<any>(),
    DB.prepare("SELECT id, network, title, broken FROM channels WHERE user_id = ?").bind(user.id).all(),
  ]);
  return c.json({ pilots: list.results.map((p) => ({ ...p, config: JSON.parse(p.config) })), posts: posts.results.map((p) => ({ ...p, scenes: JSON.parse(p.scenes) })), channels: channels.results, youtube: youtubeOn(c.env) });
});

pilots.post("/", async (c) => {
  const user = need(c), body = await c.req.json<any>(), plan = PLANS[(await standing(c.env, user)).plan];
  if (!plan.pilots) throw new Oops(402, "Autopilot is part of the paid plans.", "upgrade");
  const config = clean(body.config ?? {}, plan.everyHours), name = str(body.name, 60) || config.topic.slice(0, 40);
  if (config.topic.length < 3) throw new Oops(400, "Write what the videos should be about.");
  if (config.from >= config.to) throw new Oops(400, "The first hour must come before the last hour.");
  if (body.id) {
    const done = await c.env.DB.prepare("UPDATE pilots SET name = ?, config = ? WHERE id = ? AND user_id = ? RETURNING id").bind(name, JSON.stringify(config), String(body.id), user.id).first();
    if (!done) throw new Oops(404, "There's nothing here.");
    return c.json({ id: body.id });
  }
  const id = randomId(8); // counted and inserted in one statement, so two tabs can't go past the limit
  const made = await c.env.DB.prepare("INSERT INTO pilots (id, user_id, name, config, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM pilots WHERE user_id = ?2) < ?6 RETURNING id")
    .bind(id, user.id, name, JSON.stringify(config), now(), plan.pilots).first();
  if (!made) throw new Oops(402, msg("Your plan has {n} autopilot. Pro has 5.", { n: plan.pilots }), "upgrade");
  return c.json({ id });
});

pilots.delete("/:id", async (c) => {
  const user = need(c), id = c.req.param("id");
  await c.env.DB.batch([c.env.DB.prepare("DELETE FROM posts WHERE pilot_id = ? AND user_id = ? AND status = 'written'").bind(id, user.id), c.env.DB.prepare("DELETE FROM pilots WHERE id = ? AND user_id = ?").bind(id, user.id)]);
  return c.json({ ok: true });
});

/** Writes the script for the next free slot. The browser asks again until its calendar is full. */
pilots.post("/:id/write", async (c) => {
  const user = need(c), { DB } = c.env, s = await standing(c.env, user), plan = PLANS[s.plan];
  if (!plan.pilots) throw new Oops(402, "Autopilot is part of the paid plans.", "upgrade");
  await limit(c, "pilot", 80, 86_400, user.id);
  const row = await DB.prepare("SELECT id, config FROM pilots WHERE id = ? AND user_id = ?").bind(c.req.param("id"), user.id).first<{ id: string; config: string }>();
  if (!row) throw new Oops(404, "There's nothing here.");
  const waiting = await DB.prepare("SELECT COUNT(*) n FROM posts WHERE user_id = ? AND status = 'written'").bind(user.id).first<{ n: number }>();
  if (s.topics.used + (waiting?.n ?? 0) >= s.topics.limit) throw new Oops(402, msg("You've used this month's topic videos: {n} of {n}.", { n: s.topics.limit }), "limit");
  const config = clean(JSON.parse(row.config), plan.everyHours);
  const past = (await DB.prepare("SELECT at, title FROM posts WHERE pilot_id = ? ORDER BY at DESC LIMIT 40").bind(row.id).all<{ at: number; title: string }>()).results;
  const at = nextSlot(config, past[0]?.at, now());
  const answer = await writeScript(c.env, { topic: config.topic, about: config.angle, seconds: config.seconds, lang: config.lang, avoid: past.map((p) => p.title), trends: config.trends ? await trendTitles(c.env, 20) : [], channel: JSON.parse(user.profile).topics });
  if (!answer) throw new Oops(503, "Today's free writing allowance is used up. Come back tomorrow to fill the rest.", "ai-off");
  const id = randomId(8);
  const done = await DB.prepare("INSERT OR IGNORE INTO posts (id, user_id, pilot_id, at, status, title, post, scenes, created_at) VALUES (?,?,?,?,'written',?,?,?,?) RETURNING id")
    .bind(id, user.id, row.id, at, answer.title, answer.post, JSON.stringify(answer.scenes), now()).first();
  if (!done) throw new Oops(409, "Another tab is filling this calendar. Close it, then try again.");
  return c.json({ id, pilot: row.id, at, status: "written", ...answer, url: null });
});

/** Clips scheduled by hand from the studio. */
pilots.post("/posts", async (c) => {
  const user = need(c), b = await c.req.json<any>(), id = randomId(8);
  if (!PLANS[(await standing(c.env, user)).plan].pilots) throw new Oops(402, "Scheduling is part of the paid plans.", "upgrade");
  await limit(c, "posts", 200, 86_400, user.id);
  await c.env.DB.prepare("INSERT INTO posts (id, user_id, at, status, title, post, url, created_at) VALUES (?,?,?,?,?,?,?,?)")
    .bind(id, user.id, between(b.at, 0, 4e12, now()), "scheduled", str(b.title, 100), str(b.post, 1000), link(b.url), now()).run();
  return c.json({ id });
});
const link = (v: unknown) => (typeof v === "string" && /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\/[\w\-?=/]+$/.test(v) ? v : null);

pilots.patch("/posts/:id", async (c) => {
  const user = need(c), b = await c.req.json<any>(), id = c.req.param("id");
  const old = await c.env.DB.prepare("SELECT * FROM posts WHERE id = ? AND user_id = ?").bind(id, user.id).first<any>();
  if (!old) throw new Oops(404, "There's nothing here.");
  const scenes = Array.isArray(b.scenes) ? JSON.stringify(b.scenes.slice(0, 40).map((s: any) => ({ say: str(s?.say, 400), show: str(s?.show, 60) }))) : old.scenes;
  await c.env.DB.prepare("UPDATE posts SET title = ?, post = ?, scenes = ?, status = ?, url = ? WHERE id = ?")
    .bind(typeof b.title === "string" ? str(b.title, 100) : old.title, typeof b.post === "string" ? str(b.post, 1000) : old.post, scenes, pick(b.status, ["written", "scheduled", "saved"] as const, old.status), link(b.url) ?? old.url, id).run();
  return c.json({ ok: true });
});
pilots.delete("/posts/:id", async (c) => { const user = need(c); await c.env.DB.prepare("DELETE FROM posts WHERE id = ? AND user_id = ? AND status != 'scheduled'").bind(c.req.param("id"), user.id).run(); return c.json({ ok: true }); });
