import type { Context } from "hono";
import { BRAND, exportLimit, LAUNCH, PLANS, type PlanId } from "../lib/plans";
import { isLang, msg, type Lang } from "../lib/msg";

export type Env = {
  DB: D1Database; ASSETS: Fetcher; AI?: Ai;
  SITE_URL?: string; ADMIN_EMAILS?: string; DEV?: string;
  RESEND_API_KEY?: string; EMAIL_FROM?: string; POSTAL_ADDRESS?: string; RESEND_API?: string;
  GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string;
  POLAR_ACCESS_TOKEN?: string; POLAR_SANDBOX?: string; POLAR_API?: string;
  PEXELS_API_KEY?: string;
  AI_URL?: string; AI_KEY?: string; AI_MODEL?: string; YOUTUBE?: string; GOOGLE_API?: string; PICTURE_URL?: string; // any OpenAI-compatible service, instead of Workers AI
};
export type User = {
  id: string; email: string; name: string; created_at: number; admin: number; comp_plan: PlanId | null; profile: string;
  referral_code: string; referred_by: string | null; tips: number; lang: Lang;
};
export type App = { Bindings: Env; Variables: { user: User | null } };
export type C = Context<App>;

export const now = () => Date.now();
export const DAY = 86_400_000;
export const month = () => new Date().toISOString().slice(0, 7);

export function randomId(bytes = 16) {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export async function sha256(s: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

export const site = (c: C) => (c.env.SITE_URL || new URL(c.req.url).origin).replace(/\/$/, "");

/** Fails with a message the page can show as it is. */
export class Oops extends Error {
  constructor(public status: 400 | 401 | 402 | 403 | 404 | 409 | 429 | 502 | 503, message: string, public code?: string) { super(message); }
}

export const ip = (c: C) => c.req.header("cf-connecting-ip") ?? "local";

export async function limit(c: C, name: string, max: number, seconds: number, who = ip(c)) {
  const slot = Math.floor(now() / (seconds * 1000));
  const key = await sha256(`${name}:${who}:${slot}`);
  const row = await c.env.DB.prepare("INSERT INTO counters (key, n, expires_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET n = n + 1 RETURNING n")
    .bind(key, (slot + 1) * seconds * 1000).first<{ n: number }>();
  if ((row?.n ?? 0) > max) throw new Oops(429, "That's a lot of tries in a short time. Wait a few minutes, then try again.");
}

export const count = (env: Env, name: string, n = 1) =>
  env.DB.prepare("INSERT INTO stats (day, name, n) VALUES (?, ?, ?) ON CONFLICT(day, name) DO UPDATE SET n = n + excluded.n")
    .bind(new Date().toISOString().slice(0, 10), name, n).run();

export async function setting(env: Env, key: string) {
  return (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string }>())?.value ?? null;
}
export const saveSetting = (env: Env, key: string, value: string) =>
  env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, value).run();

/** Places left in the launch offer. The column keeps its first name, founding. */
export async function launchLeft(env: Env) {
  const row = await env.DB.prepare("SELECT COUNT(*) n FROM subscriptions WHERE founding = 1").first<{ n: number }>();
  return Math.max(0, LAUNCH.seats - (row?.n ?? 0));
}

export type Sub = { id: string; plan: PlanId; interval: string; status: string; amount: number; period_end: number; canceling: number; founding: number; started_at: number };
const GRACE = 3 * DAY; // renewals can arrive a little after the period ends

export async function subscription(env: Env, userId: string) {
  return env.DB.prepare("SELECT * FROM subscriptions WHERE user_id = ? AND status IN ('active','trialing','past_due') AND period_end > ? ORDER BY amount DESC LIMIT 1")
    .bind(userId, now() - GRACE).first<Sub>();
}

export async function standing(env: Env, user: User) {
  const [sub, used, refs] = await Promise.all([
    subscription(env, user.id),
    env.DB.prepare("SELECT kind, COUNT(*) n FROM exports WHERE user_id = ? AND month = ? GROUP BY kind").bind(user.id, month()).all<{ kind: string; n: number }>(),
    env.DB.prepare("SELECT COUNT(*) n FROM users WHERE referred_by = ? AND EXISTS (SELECT 1 FROM exports WHERE exports.user_id = users.id)").bind(user.id).first<{ n: number }>(),
  ]);
  const plan: PlanId = user.comp_plan ?? sub?.plan ?? "free";
  const n = (kind: string) => used.results.find((r) => r.kind === kind)?.n ?? 0;
  return {
    plan, sub, referrals: refs?.n ?? 0,
    clips: { used: n("clip"), limit: exportLimit(plan, refs?.n ?? 0, !!user.referred_by) },
    topics: { used: n("topic"), limit: PLANS[plan].topics },
    ads: { used: n("ad"), limit: PLANS[plan].ads },
    pictures: { used: n("picture"), limit: PLANS[plan].pictures },
  };
}

export const need = (c: C): User => {
  const user = c.get("user");
  if (!user) throw new Oops(401, "Sign in to continue.", "signin");
  return user;
};

export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
export { BRAND };
export { isLang, msg, type Lang };

const vault = async (env: Env) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`channels:${env.GOOGLE_CLIENT_SECRET ?? ""}`)), "AES-GCM", false, ["encrypt", "decrypt"]);
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)), un64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function lock(env: Env, text: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); return `${b64(iv)}.${b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await vault(env), new TextEncoder().encode(text))))}`; }
export async function unlock(env: Env, text: string) { const [iv, data] = text.split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(iv) }, await vault(env), un64(data))); }
