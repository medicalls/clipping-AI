// Starts the real server with pretend Polar, Resend and AI services beside it.
// Run it directly to click around: npm run build, then node tests/server.mjs
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const PORT = 8790, FAKE = 8791, BASE = `http://localhost:${PORT}`, SECRET = "whsec_" + randomBytes(32).toString("base64");
export const seen = { mails: [], checkouts: [], products: [], discounts: [], hooks: [], prompts: [], pictures: [] };
export const mail = { down: false }, pictures = { down: false };
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAyCQMBk0b0WQAAAABJRU5ErkJggg==";
export const FRENCH = {}; // lines the browser tests want translated in a certain way
export const AD = {
  hooks: ["Your hands know it's winter.", "Oranges end up in soap here.", "Six weeks from one bar."],
  scenes: [{ say: "Your hands know it's winter.", photo: 0, sticker: "" }, { say: "This bar is made by hand from orange peel.", photo: 0, sticker: "Handmade" }, { say: "No palm oil, and it lasts about six weeks.", photo: 0, sticker: "" }, { say: "One bar is nine dollars.", photo: 0, sticker: "$9" }],
  card: { title: "Orange peel soap", button: "Get yours" }, post: "Winter hands, meet orange. #soap #handmade #skincare",
};
const fake = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks).toString("latin1"), data = req.headers["content-type"]?.startsWith("application/json") && body ? JSON.parse(Buffer.concat(chunks).toString()) : null, path = req.url.split("?")[0], send = (o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  const list = { "/v1/products/": seen.products, "/v1/discounts/": seen.discounts, "/v1/webhooks/endpoints": seen.hooks }[path];
  if (list) { if (req.method === "GET") return send({ items: list }); const o = { id: `${path.split("/")[2]}_${list.length}`, secret: SECRET, is_archived: false, ...data }; list.push(o); return send(o, 201); }
  if (path === "/v1/checkouts/") { seen.checkouts.push(data); return send({ url: "https://polar.test/pay" }, 201); }
  if (path === "/v1/customer-sessions/") return send({ customer_portal_url: "https://polar.test/portal" }, 201);
  if (path === "/emails") { if (mail.down) return send({ message: "down" }, 500); seen.mails.push({ ...data, key: req.headers["idempotency-key"] }); return send({ id: "m" }); }
  if (path === "/picture") { seen.pictures.push(body); return pictures.down ? send({}, 500) : send({ result: { image: PIXEL } }); }
  if (path === "/token") { const f = new URLSearchParams(body); return f.get("refresh_token") === "gone" ? send({ error: "invalid_grant" }, 400) : send({ access_token: "one-hour-key", refresh_token: "long-key" }); }
  if (path === "/revoke") return send({});
  if (path === "/youtube/v3/channels") return send({ items: [{ id: "UC1", snippet: { title: "Soap News" } }] });
  if (path === "/ai/chat/completions") {
    seen.prompts.push(data);
    const [system, user] = data.messages.map((m) => m.content), n = seen.prompts.length;
    const answer = system.includes("voiceovers") ? { title: `Soap ${n}`, scenes: [{ say: "Soap is old.", show: "soap bar" }, { say: "Older than paper.", show: "old paper" }], post: "Soap. #soap" }
      : system.includes("for dubbing") ? { lines: user.split("\n").map((l) => l.replace(/^\[\d+\] /, "")).map((l) => FRENCH[l] ?? `fr: ${l}`) }
      : system.includes("product ads") ? AD : null;
    return send({ choices: [{ message: { content: "Sure! " + JSON.stringify(answer ?? { clips: [{ i: 1, score: 250, title: "<b>Hi</b>", why: "It lands.", post: "x", trend: "Nope" }, { i: 99, score: 1 }] }) } }] });
  }
  send({ path }, 404);
}).listen(FAKE);

const dir = mkdtempSync(join(tmpdir(), "loudcut-")), vars = join(dir, "vars");
writeFileSync(vars, Object.entries({
  DEV: "1", SITE_URL: BASE, ADMIN_EMAILS: "boss@example.com", POLAR_ACCESS_TOKEN: "test", POLAR_API: `http://localhost:${FAKE}`, RESEND_API_KEY: "test", EMAIL_FROM: "Loudcut <hi@example.com>",
  RESEND_API: `http://localhost:${FAKE}/emails`, POSTAL_ADDRESS: "1 Test Street", AI_URL: `http://localhost:${FAKE}/ai`, AI_MODEL: "fake", PICTURE_URL: `http://localhost:${FAKE}/picture`, GOOGLE_API: `http://localhost:${FAKE}`, YOUTUBE: "1", GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test",
}).map(([k, v]) => `${k}="${v}"`).join("\n"));
const state = ["--local", "--persist-to", dir];
const run = (args) => new Promise((ok, no) => spawn("npx", ["wrangler", ...args], { stdio: ["ignore", "ignore", "inherit"] }).on("exit", (c) => (c ? no(new Error(args.join(" "))) : ok())));
await run(["d1", "migrations", "apply", "DB", ...state]);
const env = { ...process.env, no_proxy: "localhost,127.0.0.1", NO_PROXY: "localhost,127.0.0.1" };
const dev = spawn("npx", ["wrangler", "dev", "--port", PORT, "--test-scheduled", "--env-file", vars, ...state], { env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
export let log = ""; dev.stdout.on("data", (d) => (log += d)); dev.stderr.on("data", (d) => (log += d));
export const sql = async (q) => { const out = await new Promise((ok) => { let s = ""; const p = spawn("npx", ["wrangler", "d1", "execute", "DB", ...state, "--json", "--command", q]); p.stdout.on("data", (d) => (s += d)); p.on("exit", () => ok(s)); }); return JSON.parse(out.slice(out.indexOf("[")))[0].results; };

export const stop = () => { try { process.kill(-dev.pid); } catch { /* already gone */ } fake.close(); };
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/config`)).ok) break; } catch { /* still starting */ } await new Promise((r) => setTimeout(r, 500)); }
if (import.meta.url === pathToFileURL(process.argv[1]).href) { console.log(`Open ${BASE}. Sign-in codes fill themselves in. boss@example.com is the admin.`); process.on("SIGTERM", () => { stop(); process.exit(); }); process.on("SIGINT", () => { stop(); process.exit(); }); }
