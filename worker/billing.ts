import { Hono } from "hono";
import { isPaid, PLANS, type Interval, type PlanId } from "../lib/plans";
import { queue } from "./email";
import { count, launchLeft, limit, need, now, Oops, saveSetting, setting, site, subscription, type App, type Env, type User } from "./lib";
import { polar } from "./polar";

/** What the app needs from a payment company. Polar implements it today; Stripe can be added beside it. */
export type SubscriptionUpdate = {
  id: string; userId: string | null; plan: PlanId; interval: Interval; status: string; amount: number;
  periodEnd: number; canceling: boolean; founding: boolean; startedAt: number; updatedAt: number;
};
export type PaymentEvent =
  | { kind: "subscription"; id: string; type: string; update: SubscriptionUpdate }
  | { kind: "payment"; id: string; type: string; payment: { id: string; userId: string | null; amount: number; refunded: number; at: number } }
  | { kind: "other"; id: string; type: string };
export type Catalog = { products: Record<string, { plan: PlanId; interval: Interval }>; launch?: string };
export interface Provider {
  name: string;
  ready(env: Env): boolean;
  setup(env: Env, site: string): Promise<{ catalog: Catalog; webhookSecret: string }>;
  checkout(env: Env, o: { product: string; discount?: string; user: User; success: string; back: string }): Promise<string>;
  portal(env: Env, user: User, back: string): Promise<string>;
  read(env: Env, req: Request, secret: string, catalog: Catalog): Promise<PaymentEvent>;
}

export const provider: Provider = polar;
export const billing = new Hono<App>();

export const catalog = async (env: Env): Promise<Catalog | null> => JSON.parse((await setting(env, "catalog")) ?? "null");

billing.post("/checkout", async (c) => {
  const user = need(c);
  await limit(c, "checkout", 20, 3600, user.id);
  const { plan, interval, launch, lang } = await c.req.json<{ plan: PlanId; interval: Interval; launch?: boolean; lang?: string }>();
  if (!isPaid(plan) || !(interval === "month" || interval === "year")) throw new Oops(400, "Choose a plan first.");
  const list = await catalog(c.env);
  if (!list || !provider.ready(c.env)) throw new Oops(503, "Paid plans open soon. Your free exports work today.", "billing-off");
  if (await subscription(c.env, user.id)) throw new Oops(409, "You already have a plan. Change it from your account page.", "has-plan");
  const product = Object.entries(list.products).find(([, p]) => p.plan === plan && p.interval === interval)?.[0];
  if (!product) throw new Oops(503, "This plan isn't available right now.");
  const half = launch && interval === "month" && list.launch && (await launchLeft(c.env)) > 0, home = site(c) + (lang === "fr" || lang === "ar" ? `/${lang}` : "");
  const url = await provider.checkout(c.env, {
    product, discount: half ? list.launch : undefined, user, success: `${home}/account?paid=1`, back: `${home}/pricing`,
  });
  await count(c.env, "checkout");
  return c.json({ url });
});

billing.post("/portal", async (c) => {
  const user = need(c);
  if (!(await c.env.DB.prepare("SELECT 1 FROM subscriptions WHERE user_id = ?").bind(user.id).first())) throw new Oops(404, "There's no paid plan on this account yet.");
  return c.json({ url: await provider.portal(c.env, user, `${site(c)}${user.lang === "en" ? "" : `/${user.lang}`}/account`) });
});

export const webhook = new Hono<App>().post("/polar", async (c) => {
  const list = await catalog(c.env), secret = await setting(c.env, "webhook_secret");
  if (!list || !secret) return c.text("not set up", 503);
  let event: PaymentEvent;
  try { event = await provider.read(c.env, c.req.raw, secret, list); } catch { return c.text("bad signature", 403); }
  const { DB } = c.env;
  if (await DB.prepare("SELECT 1 FROM webhooks WHERE id = ?").bind(event.id).first()) return c.text("seen", 202);
  if (event.kind === "subscription") await applySubscription(c.env, site(c), event.type, event.update);
  if (event.kind === "payment") {
    const p = event.payment;
    const known = p.userId ? await DB.prepare("SELECT id FROM users WHERE id = ?").bind(p.userId).first() : null;
    await DB.prepare("INSERT INTO payments (id, user_id, amount, refunded, created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET refunded = MAX(refunded, excluded.refunded)")
      .bind(p.id, known ? p.userId : null, p.amount, p.refunded, p.at).run();
  }
  // Recorded last: if anything above failed, the retry must be processed, and every step above is safe to repeat.
  await DB.prepare("INSERT OR IGNORE INTO webhooks (id, type, received_at) VALUES (?,?,?)").bind(event.id, event.type, now()).run();
  return c.text("ok", 202);
});

async function applySubscription(env: Env, home: string, type: string, u: SubscriptionUpdate) {
  const user = u.userId ? await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(u.userId).first<User>() : null;
  if (!user) return;
  const before = await env.DB.prepare("SELECT status, canceling, updated_at FROM subscriptions WHERE id = ?").bind(u.id).first<{ status: string; canceling: number; updated_at: number }>();
  if (before && before.updated_at > u.updatedAt) return; // events can arrive out of order
  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, provider, plan, interval, status, amount, period_end, canceling, founding, started_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET plan=excluded.plan, interval=excluded.interval, status=excluded.status, amount=excluded.amount, period_end=excluded.period_end,
       canceling=excluded.canceling, founding=MAX(founding, excluded.founding), updated_at=excluded.updated_at`)
    .bind(u.id, user.id, provider.name, u.plan, u.interval, u.status, u.amount, u.periodEnd, u.canceling ? 1 : 0, u.founding ? 1 : 0, u.startedAt, u.updatedAt).run();
  const was = before?.status ?? "", live = (s: string) => s === "active" || s === "trialing";
  if (live(u.status) && !live(was) && was !== "past_due") {
    await env.DB.prepare("UPDATE emails SET tries = 9, error = 'bought a plan' WHERE user_id = ? AND sent_at IS NULL AND kind IN ('welcome','nudge','open','left','limit','launch')").bind(user.id).run();
    await queue(env, home, "paid", user, { plan: PLANS[u.plan].name, exports: PLANS[u.plan].exports }); await count(env, "paid"); }
  if (u.status === "past_due" && was !== "past_due") await queue(env, home, "failed", user);
  if (u.canceling && !before?.canceling && live(u.status)) { await queue(env, home, "canceled", user, { until: u.periodEnd }); await count(env, "canceled"); }
}

export async function setupBilling(env: Env, home: string) {
  if (!provider.ready(env)) throw new Oops(503, "Add POLAR_ACCESS_TOKEN to the Cloudflare project first.");
  if (!home.startsWith("https://") && !env.DEV) throw new Oops(400, "Payments can only be set up on the live https address.");
  const { catalog: list, webhookSecret } = await provider.setup(env, home);
  await saveSetting(env, "webhook_secret", webhookSecret);
  await saveSetting(env, "catalog", JSON.stringify(list));
  return list;
}
