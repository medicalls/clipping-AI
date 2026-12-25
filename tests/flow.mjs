// Walks one customer from sign-up to refund through the real server.
// npm run build, then: npm run test:flow
import { createHmac, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BASE, log, mail, pictures, SECRET, seen, sql, stop } from "./server.mjs";

class Browser {
  cookie = "";
  async call(path, body, method = body === undefined ? "GET" : "POST", headers = {}) {
    const r = await fetch(`${BASE}/api${path}`, { method, redirect: "manual", headers: { cookie: this.cookie, ...(body instanceof FormData ? {} : { "content-type": "application/json" }), ...headers }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) });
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
const AR = JSON.parse(readFileSync(new URL("../worker/mails.json", import.meta.url))).ar.launch.subject;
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
  await step("payment setup makes 6 prices and one launch discount, once", async () => { assert.equal((await boss.call("/admin/billing/setup", {})).data.products, 6); await boss.call("/admin/billing/setup", {}); assert.equal(seen.products.length, 6); assert.equal(seen.discounts.length, 1); { const d = seen.discounts[0]; assert.equal(d.type, "percentage"); assert.equal(d.basis_points, 5000); assert.equal(d.duration_in_months, 2); } assert.equal(seen.hooks.length, 1); assert.deepEqual(seen.products.map((p) => p.prices[0].price_amount), [1900, 14400, 3900, 28800, 5900, 46800]); });
  await step("5 free exports, the same clip twice counts once, the 6th is refused", async () => {
    for (let i = 0; i < 5; i++) { const r = await ana.call("/exports", { kind: "clip", key: `k${i}` }); assert.equal(r.status, 200); assert.equal(r.data.watermark, true); }
    assert.equal((await ana.call("/exports", { kind: "clip", key: "k0" })).data.used, 5);
    const r = await ana.call("/exports", { kind: "clip", key: "k9" }); assert.equal(r.status, 402); assert.equal(r.data.code, "limit");
  });
  await step("ten exports at the same moment can't pass the limit", async () => { await bob.signIn("bob@example.com", { ref: me.user.referral }); const r = await Promise.all(Array.from({ length: 12 }, (_, i) => bob.call("/exports", { kind: "clip", key: `p${i}` }))); assert.equal(r.filter((x) => x.status === 200).length, 7, "5 plus 2 for being invited"); });
  await step("an invite gives the sender 2 more", async () => { const m = (await ana.call("/me")).data; assert.equal(m.clips.limit, 7); assert.equal(m.referrals, 1); });
  await step("free accounts can't save brand kits", async () => assert.equal((await ana.call("/me", { kits: [{ id: "1", name: "x" }] }, "PATCH")).status, 402));
  await step("the launch discount goes on monthly plans only, and the buyer is carried along", async () => { assert.equal((await ana.call("/billing/checkout", { plan: "shop", interval: "month", launch: true, lang: "fr" })).data.url, "https://polar.test/pay"); let c = seen.checkouts.at(-1); assert.equal(c.external_customer_id, me.user.id); assert.equal(c.discount_id, "discounts_0"); assert.deepEqual(c.products, ["products_4"]); assert.match(c.success_url, /\/fr\/account/); await ana.call("/billing/checkout", { plan: "creator", interval: "year", launch: true }); c = seen.checkouts.at(-1); assert.equal(c.discount_id, undefined); assert.deepEqual(c.products, ["products_1"]); });
  const start = Date.now() - 60_000;
  const sub = (o = {}) => ({ id: "sub_1", product_id: "products_1", customer: { external_id: me.user.id }, status: "active", amount: 9900, discount_id: "discounts_0", current_period_end: iso(start + 365 * DAY), cancel_at_period_end: false, started_at: iso(start), created_at: iso(start), modified_at: iso(start), ...o });
  await step("forged, altered and old payment messages are refused", async () => { assert.equal((await hook("subscription.active", sub(), { secret: "whsec_" + randomBytes(32).toString("base64") })).status, 403); assert.equal((await hook("subscription.active", sub(), { age: 900 })).status, 403); assert.equal((await ana.call("/me")).data.plan, "free"); });
  await step("a payment turns the plan on", async () => { assert.equal((await hook("subscription.active", sub(), { id: "evt_a" })).status, 202); assert.equal((await hook("subscription.active", sub(), { id: "evt_a" })).status, 202); const m = (await ana.call("/me")).data; assert.equal(m.plan, "creator"); assert.equal(m.clips.limit, 300); assert.equal((await ana.call("/config")).data.launch, 99); assert.equal((await ana.call("/exports", { kind: "clip", key: "k9" })).data.watermark, false); });
  await step("a second plan can't be bought by mistake, the portal opens", async () => { assert.equal((await ana.call("/billing/checkout", { plan: "pro", interval: "month" })).data.code, "has-plan"); assert.equal((await ana.call("/billing/portal", {})).data.url, "https://polar.test/portal"); });
  await step("orders add up and refunds come off", async () => { const o = { id: "ord_1", customer: { external_id: me.user.id }, net_amount: 9900, refunded_amount: 0, created_at: iso(start) }; await hook("order.paid", o); await hook("order.paid", o); assert.equal((await boss.call("/admin/overview")).data.revenue, 9900); await hook("order.refunded", { ...o, refunded_amount: 9900 }); await hook("order.paid", o); assert.equal((await boss.call("/admin/overview")).data.revenue, 0); });
  await step("paid accounts save one brand kit, cleaned", async () => { assert.equal((await ana.call("/me", { kits: [{ id: "1", name: "A", accent: "red;x", captions: "loud", logo: "javascript:1" }] }, "PATCH")).status, 200); const k = (await ana.call("/me")).data.user.profile.kits[0]; assert.equal(k.accent, "#FFE14A"); assert.equal(k.logo, null); assert.equal((await ana.call("/me", { kits: [{ id: "1" }, { id: "2" }] }, "PATCH")).status, 402); });
  await step("canceling keeps the plan until the end, late messages don't undo it", async () => { await hook("subscription.updated", sub({ cancel_at_period_end: true, modified_at: iso(start + 5000) })); await hook("subscription.updated", sub({ modified_at: iso(start + 1000) })); const m = (await ana.call("/me")).data; assert.equal(m.plan, "creator"); assert.equal(m.subscription.canceling, true); });
  await step("an ended plan goes back to free", async () => { await hook("subscription.revoked", sub({ status: "canceled", ended_at: iso(Date.now()), modified_at: iso(start + 9000) })); assert.equal((await ana.call("/me")).data.plan, "free"); });
  await step("ranking is cleaned: wrong numbers dropped, scores capped, tags removed", async () => { const { data } = await ana.call("/ai/pick", { clips: [{ text: "one" }, { text: "two" }] }); assert.equal(data.clips.length, 1); assert.equal(data.clips[0].score, 99); assert.equal(data.clips[0].title, "b Hi /b"); assert.equal(data.clips[0].trend, undefined); });
  await step("scripts come back as scenes", async () => assert.equal((await ana.call("/ai/script", { topic: "the history of soap", seconds: 30 })).data.scenes[0].say, "Soap is old."));
  await step("the script is asked for in the chosen language", async () => { await ana.call("/ai/script", { topic: "soap", seconds: 30, lang: "ar" }); assert.match(seen.prompts.at(-1).messages[0].content, /in Arabic/); });
  await step("translation keeps the number of lines", async () => { const r = await ana.call("/ai/translate", { lines: ["Hello there.", "Second line."], from: "en", to: "fr" }); assert.deepEqual(r.data.lines, ["fr: Hello there.", "fr: Second line."]); assert.equal((await ana.call("/ai/translate", { lines: ["x"], to: "fr; drop" })).status, 400); assert.equal((await anon.call("/ai/translate", { lines: ["x"], to: "fr" })).status, 401); });
  await step("ads use only photos that exist", async () => { const r = await ana.call("/ai/ad", { product: "Soap", facts: "Made by hand from orange peel", photos: 1, seconds: 20, format: "problem", lang: "en" }); assert.equal(r.data.hooks.length, 3); assert.ok(r.data.scenes.every((s) => s.photo === 0)); assert.equal((await ana.call("/ai/ad", { product: "Soap", facts: "" })).status, 400); });
  const shot = () => { const f = new FormData(); f.append("photo", new Blob([new Uint8Array(200)], { type: "image/png" }), "p.png"); f.append("place", "kitchen"); f.append("product", "Soap"); f.append("aspect", "9:16"); return f; };
  await step("AI pictures: a failed one isn't counted, the monthly limit holds", async () => { pictures.down = true; assert.equal((await ana.call("/ai/picture", shot())).status, 503); pictures.down = false; const r = await Promise.all(Array.from({ length: 5 }, () => ana.call("/ai/picture", shot()))); assert.equal(r.filter((x) => x.status === 200).length, 2); assert.match(seen.pictures.at(-1), /kitchen counter/); });
  await step("the stock proxy only fetches from Pexels", async () => { for (const u of ["https://evil.test/a", "http://videos.pexels.com/a", "https://videos.pexels.com.evil.test/a", "https://videos.pexels.com:8443/a"]) assert.equal((await ana.call(`/ai/stock/file?u=${encodeURIComponent(u)}`)).status, 400); });
  await step("gifted plans work", async () => { const id = (await bob.call("/me")).data.user.id; assert.equal((await boss.call(`/admin/users/${id}/plan`, { plan: "pro" })).status, 200); assert.equal((await bob.call("/me")).data.plan, "pro"); assert.equal((await ana.call(`/admin/users/${id}/plan`, { plan: "pro" })).status, 404); });
  await step("autopilot: paid only, limited, and it fills a calendar", async () => {
    const config = { topic: "odd facts about soap", lang: "fr", seconds: 40, every: 1, from: 9, to: 20, zone: "Europe/Paris", network: "youtube" };
    assert.equal((await ana.call("/pilots", { name: "Soap", config })).data.code, "upgrade");
    const made = await Promise.all(Array.from({ length: 8 }, () => bob.call("/pilots", { name: "Soap", config }))); assert.equal(made.filter((r) => r.status === 200).length, 5);
    const id = made.find((r) => r.status === 200).data.id, posts = []; for (let i = 0; i < 4; i++) { const r = await bob.call(`/pilots/${id}/write`, {}); assert.equal(r.status, 200, JSON.stringify(r.data)); posts.push(r.data); }
    for (let i = 1; i < 4; i++) assert.ok(posts[i].at - posts[i - 1].at >= 4 * 3_600_000, "never closer than the plan allows");
    for (const p of posts) { const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(p.at)); assert.ok(h >= 9 && h <= 20, `hour ${h}`); }
    assert.match(seen.prompts.at(-1).messages[1].content, /Already made/); assert.match(seen.prompts.at(-1).messages[0].content, /in French/);
    const url = "https://youtube.com/shorts/abc"; assert.equal((await bob.call(`/pilots/posts/${posts[0].id}`, { status: "scheduled", url }, "PATCH")).status, 200); assert.equal((await ana.call(`/pilots/posts/${posts[1].id}`, { title: "mine" }, "PATCH")).status, 404);
    const all = (await bob.call("/pilots")).data; assert.equal(all.posts.find((p) => p.id === posts[0].id).url, url); assert.equal(all.posts.length, 4);
    await bob.call(`/pilots/${id}`, undefined, "DELETE"); assert.deepEqual((await bob.call("/pilots")).data.posts.map((p) => p.status), ["scheduled"], "what YouTube already has stays listed");
  });
  await step("YouTube: connects, hands out short keys, keeps the long one locked", async () => {
    const session = bob.cookie, go = await bob.call("/youtube/connect"), state = new URL(go.headers.get("location")).searchParams.get("state"); assert.match(go.headers.get("location"), /^https:\/\/accounts\.google\.com/);
    const temp = go.headers.get("set-cookie").split(";")[0]; bob.cookie = session;
    assert.match((await bob.call("/youtube/callback?state=bad&code=1", undefined, "GET", { cookie: `${session}; ${temp}` })).headers.get("location"), /failed/);
    assert.match((await bob.call(`/youtube/callback?state=${state}&code=1`, undefined, "GET", { cookie: `${session}; ${temp}` })).headers.get("location"), /youtube=1/); bob.cookie = session;
    const [ch] = (await bob.call("/pilots")).data.channels; assert.equal(ch.title, "Soap News"); assert.equal((await bob.call("/youtube/token", { channel: ch.id })).data.token, "one-hour-key"); assert.equal((await ana.call("/youtube/token", { channel: ch.id })).status, 404);
    assert.ok(!(await sql("SELECT secret FROM channels"))[0].secret.includes("long-key")); assert.equal((await bob.call("/youtube/disconnect", { channel: ch.id })).status, 200);
  });
  await step("emails: right ones queued, sent once, failures retried", async () => {
    const cid = "c0"; await sql(`INSERT INTO users (id,email,lang,created_at,seen_at,referral_code) VALUES ('${cid}','old@example.com','fr',${Date.now() - 2 * DAY},0,'zz1'),('c1','week@example.com','ar',${Date.now() - 8 * DAY},0,'zz2')`);
    await sql("UPDATE emails SET send_at = 0"); mail.down = true; await cron(); assert.equal(seen.mails.length, 0); mail.down = false; await sql("UPDATE emails SET send_at = 0"); await cron(); await sql("UPDATE emails SET send_at = 0"); await cron(); await cron();
    const got = seen.mails.map((m) => `${m.to[0]}: ${m.subject}`).sort(); console.log("     " + got.join("\n     "));
    assert.equal(new Set(got).size, got.length, "no email twice");
    for (const x of ["old@example.com: Tu as une vidéo du mois dernier ?", `week@example.com: ${AR}`, "ana@example.com: Creator is on", "ana@example.com: Your plan is canceled", "boss@example.com: Feed me a video"]) assert.ok(got.includes(x), x);
    assert.ok(!got.includes("ana@example.com: Feed me a video"), "tips stop after buying");
    const tip = seen.mails.find((m) => m.subject.startsWith("Tu as une vidéo")); assert.match(tip.html, /1 Test Street/); assert.match(seen.mails.find((m) => m.subject === AR).html, /dir="rtl"/);
    const link = tip.headers["List-Unsubscribe"].slice(1, -1); assert.equal((await fetch(link, { method: "POST", redirect: "manual" })).status, 302); assert.equal((await sql(`SELECT tips FROM users WHERE id='${cid}'`))[0].tips, 0);
    assert.equal((await fetch(link.replace(/k=.*/, "k=bad"), { redirect: "manual" })).status, 400);
  });
  await step("deleting an account removes its data", async () => { assert.equal((await ana.call("/me", undefined, "DELETE")).status, 200); assert.equal((await ana.call("/me")).data.user, null); assert.equal((await sql("SELECT COUNT(*) n FROM users WHERE email = 'ana@example.com'"))[0].n, 0); });
  if (failed) console.log(log.slice(-3000));
} finally { stop(); }
process.exit(failed ? 1 : 0);
