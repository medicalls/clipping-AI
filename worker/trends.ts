import { count, msg, now, type Env } from "./lib";

type Trend = { title: string; about: string; source: string; url: string };
const AGENT = { "user-agent": "Loudcut/1.0", accept: "application/json" };

// Public sources whose terms allow this. TikTok, X, Reddit and Google Trends either charge or exclude commercial use.
async function wikipedia(): Promise<Trend[]> {
  for (const back of [1, 2]) { // yesterday's numbers land during the morning
    const day = new Date(now() - back * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "/");
    const res = await fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${day}`, { headers: AGENT });
    if (res.ok) return readWikipedia(await res.json());
  }
  return [];
}
export function readWikipedia(data: any): Trend[] {
  const skip = /^(Main_Page|Special:|Wikipedia:|File:|Portal:|Help:|Category:|Template:|User:|Talk:|Deaths_in|List_of|\d{4}$|XXX|Pornhub|XHamster|XNXX|\.xxx|Cleopatra$)/i;
  return (data.items?.[0]?.articles ?? []).filter((a: any) => !skip.test(a.article)).slice(0, 20).map((a: any) => ({
    title: a.article.replaceAll("_", " ").replace(/ \(.*\)$/, ""), about: msg("{n}k people looked this up on Wikipedia yesterday", { n: Math.round(a.views / 1000) }), source: "Wikipedia",
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(a.article)}`,
  }));
}
async function bluesky(): Promise<Trend[]> {
  const res = await fetch("https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrends?limit=15", { headers: AGENT });
  return res.ok ? readBluesky(await res.json()) : [];
}
export function readBluesky(data: any): Trend[] {
  return (data.trends ?? []).filter((t: any) => t.displayName && t.link && !/adult|porn|nsfw/i.test(t.category ?? "")).map((t: any) => ({
    title: String(t.displayName), about: t.postCount ? msg("{n} posts on Bluesky", { n: Number(t.postCount).toLocaleString("en-US") }) : msg("Trending on Bluesky"), source: "Bluesky", url: new URL(t.link, "https://bsky.app").href,
  }));
}
async function hackerNews(): Promise<Trend[]> {
  const res = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json", { headers: AGENT });
  if (!res.ok) return [];
  const ids = (await res.json<number[]>()).slice(0, 12);
  const items = await Promise.all(ids.map((id) => fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json<any>()).catch(() => null)));
  return items.filter((i) => i?.title && i.score > 80).map((i) => ({ title: i.title.replace(/^(Show|Ask) HN: /, ""), about: msg("{n} points on Hacker News", { n: i.score }), source: "Hacker News", url: `https://news.ycombinator.com/item?id=${i.id}` }));
}

export async function refreshTrends(env: Env) {
  const lists = await Promise.all([bluesky, wikipedia, hackerNews].map((f) => f().catch((e) => { console.error("trends", f.name, String(e)); return [] as Trend[]; })));
  const mixed: Trend[] = [];
  for (let i = 0; i < 20; i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
  if (!mixed.length) return 0; // keep yesterday's list rather than show nothing
  await env.DB.batch([
    env.DB.prepare("DELETE FROM trends"),
    ...mixed.map((t, i) => env.DB.prepare("INSERT OR IGNORE INTO trends (id, title, about, source, url, rank, fetched_at) VALUES (?,?,?,?,?,?,?)").bind(`${t.source}:${t.title}`.slice(0, 200), t.title.slice(0, 160), t.about, t.source, t.url, i, now())),
  ]);
  await count(env, "trends", mixed.length);
  return mixed.length;
}

export const listTrends = async (env: Env, n = 40) =>
  (await env.DB.prepare("SELECT title, about, source, url, fetched_at FROM trends ORDER BY rank LIMIT ?").bind(n).all<Trend & { fetched_at: number }>()).results;
export const trendTitles = async (env: Env, n: number) => (await listTrends(env, n)).map((t) => t.title);
