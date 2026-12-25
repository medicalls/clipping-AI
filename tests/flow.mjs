// Walks one customer from sign-up to refund through the real server.
// npm run build, then: npm run test:flow
import { createHmac, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { BASE, log, mail, SECRET, seen, sql, stop } from "./server.mjs";

class Browser {
  cookie = "";
  async call(path, body, method = body === undefined ? "GET" : "POST", headers = {}) {
    const r = await fetch(`${BASE}/api${path}`, { method, redirect: "manual", headers: { cookie: this.cookie, "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get("set-cookie"); if (set) this.cookie = set.split(";")[0];
    const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data, headers: r.headers };
  }
  async signIn(email, extra = {}) { const { data } = await this.call("/auth/code", { email }); const r = await this.call("/auth/verify", { email, code: data.code, ...extra }); assert.equal(r.status, 200); return this; }
}
const hook = (type, data, { secret = SECRET, id = `evt_${randomBytes(6).toString("hex")}`, age = 0 } = {}) => {
  const body = JSON.stringify({ type, data }), stamp = String(Math.floor(Date.now() / 1000) - age);
  const signature = "v1," + createHmac("sha256", Buffer.from(secret.replace("whsec_", ""), "base64")).update(`${id}.${stamp}.${body}`).digest("base64");
  return fetch(`${BASE}/api/webhooks/polar`, { method: "POST", body, headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": stamp, "webhook-signature": signature } });
};
const cron = () => fetch(`${BASE}/cdn-cgi/handler/scheduled`).then((r) => r.text());
const DAY = 86_400_000, iso = (t) => new Date(t).toISOString();
let failed = 0;
const step = async (name, f) => { try { await f(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n", e.message); } };

try {
  const boss = new Browser(), ana = new Browser(), bob = new Browser(), anon = new Browser();
  let me;
  await step("pages carry the headers the engine needs", async () => { const r = await fetch(`${BASE}/studio`); assert.equal(r.status, 200); assert.equal(r.headers.get("cross-origin-embedder-policy"), "credentialless"); assert.equal((await fetch(`${BASE}/nope`)).status, 404); });
  await step("wrong codes are refused and run out", async () => { await anon.call("/auth/code", { email: "x@example.com" }); for (let i = 0; i < 5; i++) assert.equal((await anon.call("/auth/verify", { email: "x@example.com", code: "000000" })).status, 400); assert.match((await anon.call("/auth/verify", { email: "x@example.com", code: "000000" })).data.error, /expired/); });
  await step("signed-out visitors can't export or see admin", async () => { assert.equal((await anon.call("/exports", { kind: "clip", key: "a" })).status, 401); assert.equal((await anon.call("/admin/overview")).status, 401); });
  await step("sign-up works and requests from other sites are refused", async () => { await ana.signIn("Ana@Example.com", { source: "tiktok" }); me = (await ana.call("/me")).data; assert.equal(me.user.email, "ana@example.com"); assert.equal(me.plan, "free"); assert.equal((await ana.call("/exports", { kind: "clip", key: "z" }, "POST", { origin: "https://evil.test" })).status, 403); });
  await step("only the owner sees admin", async () => { assert.equal((await ana.call("/admin/overview")).status, 404); await boss.signIn("boss@example.com"); assert.equal((await boss.call("/admin/overview")).status, 200); });
  await step("checkout waits until payments are set up", async () => { assert.equal((await ana.call("/billing/checkout", { plan: "creator", interval: "month" })).data.code, "billing-off"); assert.equal((await boss.call("/config")).data.billing, false); });
  await step("payment setup makes 4 prices, once", async () => { assert.equal((await boss.call("/admin/billing/setup", {})).data.products, 4); await boss.call("/admin/billing/setup", {}); assert.equal(seen.products.length, 4); assert.equal(seen.discounts.length, 1); assert.equal(seen.discounts[0].amount, 4500); assert.equal(seen.hooks.length, 1); assert.deepEqual(seen.products.map((p) => p.prices[0].price_amount), [1900, 14400, 3900, 28800]); });
  await step("5 free exports, the same clip twice counts once, the 6th is refused", async () => {
    for (let i = 0; i < 5; i++) { const r = await ana.call("/exports", { kind: "clip", key: `k${i}` }); assert.equal(r.status, 200); assert.equal(r.data.watermark, true); }
    assert.equal((await ana.call("/exports", { kind: "clip", key: "k0" })).data.used, 5);
    const r = await ana.call("/exports", { kind: "clip", key: "k9" }); assert.equal(r.status, 402); assert.equal(r.data.code, "limit");
  });
  await step("ten exports at the same moment can't pass the limit", async () => { await bob.signIn("bob@example.com", { ref: me.user.referral }); const r = await Promise.all(Array.from({ length: 12 }, (_, i) => bob.call("/exports", { kind: "clip", key: `p${i}` }))); assert.equal(r.filter((x) => x.status === 200).length, 7, "5 plus 2 for being invited"); });
  await step("an invite gives the sender 2 more", async () => { const m = (await ana.call("/me")).data; assert.equal(m.clips.limit, 7); assert.equal(m.referrals, 1); });
  await step("free accounts can't save brand kits", async () => assert.equal((await ana.call("/me", { kits: [{ id: "1", name: "x" }] }, "PATCH")).status, 402));
  await step("founding checkout carries the buyer and the discount", async () => { assert.equal((await ana.call("/billing/checkout", { plan: "creator", interval: "year", founding: true })).data.url, "https://polar.test/pay"); const c = seen.checkouts.at(-1); assert.equal(c.external_customer_id, me.user.id); assert.equal(c.discount_id, "discounts_0"); assert.deepEqual(c.products, ["products_1"]); });
  const start = Date.now() - 60_000;
  const sub = (o = {}) => ({ id: "sub_1", product_id: "products_1", customer: { external_id: me.user.id }, status: "active", amount: 9900, discount_id: "discounts_0", current_period_end: iso(start + 365 * DAY), cancel_at_period_end: false, started_at: iso(start), created_at: iso(start), modified_at: iso(start), ...o });
  await step("forged, altered and old payment messages are refused", async () => { assert.equal((await hook("subscription.active", sub(), { secret: "whsec_" + randomBytes(32).toString("base64") })).status, 403); assert.equal((await hook("subscription.active", sub(), { age: 900 })).status, 403); assert.equal((await ana.call("/me")).data.plan, "free"); });
  await step("a payment turns the plan on", async () => { assert.equal((await hook("subscription.active", sub(), { id: "evt_a" })).status, 202); assert.equal((await hook("subscription.active", sub(), { id: "evt_a" })).status, 202); const m = (await ana.call("/me")).data; assert.equal(m.plan, "creator"); assert.equal(m.clips.limit, 300); assert.equal((await ana.call("/config")).data.founding, 49); assert.equal((await ana.call("/exports", { kind: "clip", key: "k9" })).data.watermark, false); });
  await step("a second plan can't be bought by mistake, the portal opens", async () => { assert.equal((await ana.call("/billing/checkout", { plan: "pro", interval: "month" })).data.code, "has-plan"); assert.equal((await ana.call("/billing/portal", {})).data.url, "https://polar.test/portal"); });
  await step("orders add up and refunds come off", async () => { const o = { id: "ord_1", customer: { external_id: me.user.id }, net_amount: 9900, refunded_amount: 0, created_at: iso(start) }; await hook("order.paid", o); await hook("order.paid", o); assert.equal((await boss.call("/admin/overview")).data.revenue, 9900); await hook("order.refunded", { ...o, refunded_amount: 9900 }); await hook("order.paid", o); assert.equal((await boss.call("/admin/overview")).data.revenue, 0); });
  await step("paid accounts save one brand kit, cleaned", async () => { assert.equal((await ana.call("/me", { kits: [{ id: "1", name: "A", accent: "red;x", captions: "loud", logo: "javascript:1" }] }, "PATCH")).status, 200); const k = (await ana.call("/me")).data.user.profile.kits[0]; assert.equal(k.accent, "#FFE14A"); assert.equal(k.logo, null); assert.equal((await ana.call("/me", { kits: [{ id: "1" }, { id: "2" }] }, "PATCH")).status, 402); });
  await step("canceling keeps the plan until the end, late messages don't undo it", async () => { await hook("subscription.updated", sub({ cancel_at_period_end: true, modified_at: iso(start + 5000) })); await hook("subscription.updated", sub({ modified_at: iso(start + 1000) })); const m = (await ana.call("/me")).data; assert.equal(m.plan, "creator"); assert.equal(m.subscription.canceling, true); });
  await step("an ended plan goes back to free", async () => { await hook("subscription.revoked", sub({ status: "canceled", ended_at: iso(Date.now()), modified_at: iso(start + 9000) })); assert.equal((await ana.call("/me")).data.plan, "free"); });
  await step("ranking is cleaned: wrong numbers dropped, scores capped, tags removed", async () => { const { data } = await ana.call("/ai/pick", { clips: [{ text: "one" }, { text: "two" }] }); assert.equal(data.clips.length, 1); assert.equal(data.clips[0].score, 99); assert.equal(data.clips[0].title, "b Hi /b"); assert.equal(data.clips[0].trend, undefined); });
  await step("scripts come back as scenes", async () => assert.equal((await ana.call("/ai/script", { topic: "the history of soap", seconds: 30 })).data.scenes[0].say, "Soap is old."));
  await step("the stock proxy only fetches from Pexels", async () => { for (const u of ["https://evil.test/a", "http://videos.pexels.com/a", "https://videos.pexels.com.evil.test/a", "https://videos.pexels.com:8443/a"]) assert.equal((await ana.call(`/ai/stock/file?u=${encodeURIComponent(u)}`)).status, 400); });
  await step("gifted plans work", async () => { const id = (await bob.call("/me")).data.user.id; assert.equal((await boss.call(`/admin/users/${id}/plan`, { plan: "pro" })).status, 200); assert.equal((await bob.call("/me")).data.plan, "pro"); assert.equal((await ana.call(`/admin/users/${id}/plan`, { plan: "pro" })).status, 404); });
  await step("emails: right ones queued, sent once, failures retried", async () => {
    const cid = "c0"; await sql(`INSERT INTO users (id,email,created_at,seen_at,referral_code) VALUES ('${cid}','old@example.com',${Date.now() - 2 * DAY},0,'zz1'),('c1','week@example.com',${Date.now() - 8 * DAY},0,'zz2')`);
    await sql("UPDATE emails SET send_at = 0"); mail.down = true; await cron(); assert.equal(seen.mails.length, 0); mail.down = false; await sql("UPDATE emails SET send_at = 0"); await cron(); await sql("UPDATE emails SET send_at = 0"); await cron(); await cron();
    const got = seen.mails.map((m) => `${m.to[0]}: ${m.subject}`).sort(); console.log("     " + got.join("\n     "));
    assert.equal(new Set(got).size, got.length, "no email twice");
    for (const x of ["old@example.com: Got a video from last month?", "week@example.com: $99 for your first year", "ana@example.com: Creator is on", "ana@example.com: Your plan is canceled", "boss@example.com: Feed me a video"]) assert.ok(got.includes(x), x);
    assert.ok(!got.includes("ana@example.com: Feed me a video"), "tips stop after buying");
    const tip = seen.mails.find((m) => m.subject.startsWith("Got a video")); assert.match(tip.html, /1 Test Street/);
    const link = tip.headers["List-Unsubscribe"].slice(1, -1); assert.equal((await fetch(link, { method: "POST", redirect: "manual" })).status, 302); assert.equal((await sql(`SELECT tips FROM users WHERE id='${cid}'`))[0].tips, 0);
    assert.equal((await fetch(link.replace(/k=.*/, "k=bad"), { redirect: "manual" })).status, 400);
  });
  await step("deleting an account removes its data", async () => { assert.equal((await ana.call("/me", undefined, "DELETE")).status, 200); assert.equal((await ana.call("/me")).data.user, null); assert.equal((await sql("SELECT COUNT(*) n FROM users WHERE email = 'ana@example.com'"))[0].n, 0); });
  if (failed) console.log(log.slice(-3000));
} finally { stop(); }
process.exit(failed ? 1 : 0);
