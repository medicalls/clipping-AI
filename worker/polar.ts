import { BRAND, LAUNCH, PAID, PLANS, type Interval } from "../lib/plans";
import type { Catalog, PaymentEvent, Provider } from "./billing";
import { Oops, type Env } from "./lib";

const VERSION = "2026-10";
const base = (env: Env) => env.POLAR_API || (env.POLAR_SANDBOX ? "https://sandbox-api.polar.sh" : "https://api.polar.sh");

async function call<T = any>(env: Env, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${base(env)}/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${env.POLAR_ACCESS_TOKEN}`, "content-type": "application/json", "polar-version": VERSION },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    console.error("polar", method, path, res.status, (await res.text()).slice(0, 500));
    throw new Oops(502, "The payment page didn't open. Nothing was charged. Try again in a minute.");
  }
  return res.status === 204 ? (undefined as T) : res.json<T>();
}

/** Finds what an earlier setup made, so running setup twice never makes duplicates. */
async function existing(env: Env, path: string, key: string) {
  const { items } = await call<{ items: any[] }>(env, "GET", `${path}?limit=100`);
  return items.find((i) => i.metadata?.loudcut === key && !i.is_archived);
}

export const polar: Provider = {
  name: "polar",
  ready: (env) => !!env.POLAR_ACCESS_TOKEN,

  async setup(env, home) {
    const catalog: Catalog = { products: {} };
    for (const plan of PAID) for (const interval of ["month", "year"] as Interval[]) {
      // The price is part of the key: changing a price in lib/plans.ts makes a new product and leaves current customers on theirs.
      const cents = PLANS[plan][interval] * 100, key = `${plan}-${interval}-${cents}`;
      const product = (await existing(env, "/products/", key)) ?? await call(env, "POST", "/products/", {
        name: `${BRAND.name} ${PLANS[plan].name}, ${interval}ly`, description: PLANS[plan].features.join("\n"), recurring_interval: interval,
        prices: [{ amount_type: "fixed", price_amount: cents, price_currency: "usd" }], metadata: { loudcut: key },
      });
      catalog.products[product.id] = { plan, interval };
    }
    const monthly = Object.entries(catalog.products).filter(([, p]) => p.interval === "month").map(([id]) => id), key = `launch-${LAUNCH.percent}-${LAUNCH.months}-${monthly.length}`;
    const discount = (await existing(env, "/discounts/", key)) ?? await call(env, "POST", "/discounts/", {
      name: "Launch offer", type: "percentage", basis_points: LAUNCH.percent * 100, duration: "repeating", duration_in_months: LAUNCH.months, max_redemptions: LAUNCH.seats, products: monthly, metadata: { loudcut: key },
    });
    catalog.launch = discount.id;
    const url = `${home}/api/webhooks/polar`;
    const hooks = await call<{ items: any[] }>(env, "GET", "/webhooks/endpoints?limit=100");
    const hook = hooks.items.find((h) => h.url === url) ?? await call(env, "POST", "/webhooks/endpoints", {
      url, format: "raw", api_version: VERSION, name: BRAND.name,
      events: ["subscription.created", "subscription.updated", "subscription.active", "subscription.canceled", "subscription.uncanceled", "subscription.revoked", "subscription.past_due", "order.paid", "order.refunded"],
    });
    return { catalog, webhookSecret: hook.secret };
  },

  async checkout(env, o) {
    const res = await call<{ url: string }>(env, "POST", "/checkouts/", {
      products: [o.product], external_customer_id: o.user.id, customer_email: o.user.email, customer_name: o.user.name || undefined,
      discount_id: o.discount, allow_discount_codes: !o.discount, success_url: o.success, return_url: o.back, metadata: { user: o.user.id },
    });
    return res.url;
  },

  async portal(env, user, back) {
    const res = await call<{ customer_portal_url: string }>(env, "POST", "/customer-sessions/", { external_customer_id: user.id, return_url: back });
    return res.customer_portal_url;
  },

  async read(_env, req, secret, catalog): Promise<PaymentEvent> {
    const body = await req.text();
    const id = await verify(body, req.headers, secret);
    const { type, data } = JSON.parse(body);
    if (type.startsWith("subscription.")) {
      const product = catalog.products[data.product_id];
      if (!product) return { kind: "other", id, type };
      return {
        kind: "subscription", id, type, update: {
          id: data.id, userId: data.customer?.external_id ?? data.metadata?.user ?? null, ...product, status: data.status, amount: data.amount,
          // A revoked subscription ends now, whatever its paid period said.
          periodEnd: Date.parse(data.ended_at ?? data.current_period_end), canceling: !!data.cancel_at_period_end,
          founding: !!catalog.launch && data.discount_id === catalog.launch,
          startedAt: Date.parse(data.started_at ?? data.created_at), updatedAt: Date.parse(data.modified_at ?? data.created_at),
        },
      };
    }
    if (type === "order.paid" || type === "order.refunded")
      return { kind: "payment", id, type, payment: { id: data.id, userId: data.customer?.external_id ?? null, amount: data.net_amount ?? data.amount ?? 0, refunded: data.refunded_amount ?? 0, at: Date.parse(data.created_at) } };
    return { kind: "other", id, type };
  },
};

/** Standard Webhooks. Secrets made before 8 Sep 2026 use the raw string as the key, newer ones its decoded form. */
export async function verify(body: string, headers: Headers, secret: string, at = Date.now()) {
  const id = headers.get("webhook-id"), stamp = headers.get("webhook-timestamp"), signatures = headers.get("webhook-signature");
  if (!id || !stamp || !signatures) throw new Error("missing headers");
  if (!(Math.abs(at / 1000 - Number(stamp)) < 300)) throw new Error("too old");
  const bytes = new TextEncoder().encode(`${id}.${stamp}.${body}`);
  const keys = [new TextEncoder().encode(secret)];
  const decoded = base64(secret.replace(/^whsec_/, ""));
  if (decoded?.length) keys.push(decoded);
  for (const part of signatures.split(" ")) {
    const [version, value] = part.split(",");
    const signature = version === "v1" && value ? base64(value) : null;
    if (!signature) continue;
    for (const raw of keys) {
      const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
      if (await crypto.subtle.verify("HMAC", key, signature, bytes)) return id;
    }
  }
  throw new Error("no match");
}
const base64 = (s: string) => { try { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { return null; } };
