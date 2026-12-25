import { LAUNCH, PLANS, REFERRAL } from "../lib/plans";
import words from "./mails.json";
import { BRAND, DAY, esc, isLang, launchLeft, month, now, randomId, setting, sha256, type Env, type Lang } from "./lib";

type Text = { subject: string; title: string; body: string[]; button?: string };
export type MailKind = Exclude<keyof typeof words.en, "_layout">;
type Vars = Record<string, string | number>;
/** Where each button leads. */
const LINKS: Partial<Record<MailKind, string>> = { welcome: "/studio", nudge: "/studio", open: "/studio", left: "/pricing", launch: "/pricing", limit: "/pricing", paid: "/studio", failed: "/account", canceled: "/account", renewal: "/account", pilot: "/studio/autopilot" };
const TIPS = new Set<MailKind>(["welcome", "nudge", "open", "left", "launch", "limit"]); // promotional, so they carry an address and a way out

const always = (): Vars => ({ creator: PLANS.creator.month, creatorYear: PLANS.creator.year, half: (PLANS.creator.month * (100 - LAUNCH.percent)) / 100, seats: LAUNCH.seats, bonus: REFERRAL.bonus, founder: BRAND.founder, exports: PLANS.creator.exports });
export const day = (t: number, lang: Lang) => new Date(t).toLocaleDateString({ en: "en-US", fr: "fr-FR", ar: "ar-u-nu-latn" }[lang], { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function compose(kind: MailKind, lang: Lang, site: string, given: Vars) {
  const m = (words as unknown as Record<Lang, Record<MailKind, Text>>)[lang][kind], vars: Vars = { ...always(), ...given };
  for (const k of ["on", "until"]) if (typeof vars[k] === "number") vars[k] = day(vars[k] as number, lang);
  const plain = (t: string) => t.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
  // Values are escaped, then isolated so a link or a name keeps its place inside Arabic text.
  const html = (t: string) => esc(t).replace(/\{(\w+)\}/g, (_, k) => {
    const v = esc(String(vars[k] ?? ""));
    if (k === "code") return `<span dir="ltr" style="font-size:34px;font-weight:800;letter-spacing:6px">${v}</span>`;
    if (k === "link") return `<a dir="ltr" href="${v}">${v}</a>`;
    return typeof vars[k] === "number" ? v : `<bdi>${v}</bdi>`;
  });
  const path = LINKS[kind];
  return { subject: plain(m.subject), title: plain(m.title), body: m.body.map(html), button: m.button && path ? [m.button, `${site}${lang === "en" ? "" : `/${lang}`}${path}`] as const : undefined, tips: TIPS.has(kind) };
}

export const unsubscribeLink = async (env: Env, site: string, userId: string) => `${site}/api/unsubscribe?u=${userId}&k=${await signature(env, userId)}`;
export async function signature(env: Env, userId: string) {
  let secret = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'secret'").first<{ value: string }>())?.value;
  if (!secret) {
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('secret', ?)").bind(randomId(32)).run();
    secret = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'secret'").first<{ value: string }>())!.value;
  }
  return (await sha256(`${secret}:${userId}`)).slice(0, 32);
}

function layout(m: ReturnType<typeof compose>, lang: Lang, unsubscribe?: string, postal?: string) {
  const w = words[lang]._layout, rtl = lang === "ar", font = rtl ? "Readex Pro,Segoe UI,Tahoma,Arial,sans-serif" : "Onest,Segoe UI,Helvetica,Arial,sans-serif";
  const p = m.body.map((b) => `<p style="margin:0 0 16px;font-size:16px;line-height:${rtl ? 1.8 : 1.55}">${b}</p>`).join("");
  const b = m.button ? `<p style="margin:28px 0 8px"><a href="${m.button[1]}" style="background:#D3002D;color:#FFF7FA;text-decoration:none;font-weight:700;font-size:16px;padding:14px 22px;border-radius:10px;display:inline-block">${esc(m.button[0])}</a></p>` : "";
  const u = unsubscribe ? `<br><a href="${unsubscribe}" style="color:#7A4654">${esc(w.stop)}</a><br><bdi>${esc(postal ?? "")}</bdi>` : "";
  return `<!doctype html><html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}"><body style="margin:0;background:#FFE3F1;padding:32px 16px;font-family:${font};color:#2E0713"><table role="presentation" width="100%" dir="${rtl ? "rtl" : "ltr"}" style="max-width:560px;margin:0 auto;background:#FFF7FA;border-radius:20px"><tr><td style="padding:36px 32px;text-align:${rtl ? "right" : "left"}"><h1 style="margin:0 0 20px;font-size:28px;line-height:${rtl ? 1.4 : 1.15}">${esc(m.title)}</h1>${p}${b}</td></tr></table><p dir="${rtl ? "rtl" : "ltr"}" style="text-align:center;font-size:13px;color:#7A4654;margin:20px 0"><bdi>${BRAND.name}</bdi>. ${esc(w.tagline)}${u}</p></body></html>`;
}

export async function queue(env: Env, site: string, kind: MailKind, to: { id: string | null; email: string; tips?: number; lang?: string }, vars: Vars = {}, delay = 0) {
  const lang = isLang(to.lang) ? to.lang : "en", m = compose(kind, lang, site, vars);
  // Anti-spam law asks for a postal address in promotional email, so tips wait until one is set.
  if (m.tips && (to.tips === 0 || !env.POSTAL_ADDRESS)) return null;
  // One of these a month, even when several exports finish at the same moment.
  const id = kind === "left" || kind === "limit" ? `${kind}-${to.id}-${month()}` : randomId();
  const html = layout(m, lang, m.tips && to.id ? await unsubscribeLink(env, site, to.id) : undefined, env.POSTAL_ADDRESS);
  await env.DB.prepare("INSERT OR IGNORE INTO emails (id, user_id, address, kind, subject, html, send_at) VALUES (?,?,?,?,?,?,?)")
    .bind(id, to.id, to.email, kind, m.subject, html, now() + delay).run();
  return id;
}

export async function send(env: Env, id: string) {
  const mail = await env.DB.prepare("SELECT * FROM emails WHERE id = ? AND sent_at IS NULL").bind(id).first<{ address: string; subject: string; html: string }>();
  if (!mail) return true;
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const leave = mail.html.match(/href="([^"]+\/api\/unsubscribe\?[^"]+)"/)?.[1]; // lets Gmail and others show their own unsubscribe button
  const res = await fetch(env.RESEND_API ?? "https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": id },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [mail.address], subject: mail.subject, html: mail.html, ...(leave && { headers: { "List-Unsubscribe": `<${leave}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }) }),
  });
  if (res.ok) await env.DB.prepare("UPDATE emails SET sent_at = ? WHERE id = ?").bind(now(), id).run();
  else await env.DB.prepare("UPDATE emails SET tries = tries + 1, error = ? WHERE id = ?").bind(`${res.status} ${(await res.text()).slice(0, 200)}`, id).run();
  return res.ok;
}

/** Runs every 15 minutes: queues timed emails, then sends what is due. */
export async function emailRound(env: Env, site: string) {
  const free = "u.tips = 1 AND u.comp_plan IS NULL AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id)";
  const unsent = (kind: string) => `NOT EXISTS (SELECT 1 FROM emails m WHERE m.user_id = u.id AND m.kind = '${kind}')`;
  const find = async (where: string, from: number, to: number) =>
    (await env.DB.prepare(`SELECT u.id, u.email, u.tips, u.lang FROM users u WHERE ${free} AND ${where} LIMIT 10`).bind(now() - from * DAY, now() - to * DAY).all<{ id: string; email: string; tips: number; lang: string }>()).results;
  if (env.POSTAL_ADDRESS) {
    for (const u of await find(`${unsent("nudge")} AND u.created_at BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM exports e WHERE e.user_id = u.id)`, 4, 1)) await queue(env, site, "nudge", u);
    for (const u of await find(`${unsent("open")} AND (SELECT MIN(created_at) FROM exports e WHERE e.user_id = u.id AND e.kind = 'clip') BETWEEN ? AND ?`, 4, 1)) await queue(env, site, "open", u);
    if ((await setting(env, "catalog")) && (await launchLeft(env)) > 0) for (const u of await find(`${unsent("launch")} AND u.created_at BETWEEN ? AND ?`, 14, 7)) await queue(env, site, "launch", u);
  }

  const renewing = await env.DB.prepare(
    `SELECT s.id sid, s.amount, s.period_end, u.id, u.email, u.lang FROM subscriptions s JOIN users u ON u.id = s.user_id
     WHERE s.interval = 'year' AND s.status = 'active' AND s.canceling = 0 AND s.period_end BETWEEN ? AND ? AND (s.reminded_for IS NULL OR s.reminded_for != s.period_end) LIMIT 20`)
    .bind(now(), now() + 7 * DAY).all<{ sid: string; amount: number; period_end: number; id: string; email: string; lang: string }>();
  for (const r of renewing.results) {
    await queue(env, site, "renewal", r, { amount: (r.amount / 100).toFixed(2), on: r.period_end });
    await env.DB.prepare("UPDATE subscriptions SET reminded_for = period_end WHERE id = ?").bind(r.sid).run();
  }
  // Autopilots whose last video goes out within two days.
  const empty = await env.DB.prepare(
    `SELECT p.id pid, p.name, MAX(o.at) last, u.id, u.email, u.lang FROM pilots p JOIN posts o ON o.pilot_id = p.id JOIN users u ON u.id = p.user_id
     GROUP BY p.id HAVING last BETWEEN ? AND ? AND (p.reminded_for IS NULL OR p.reminded_for != last) LIMIT 20`)
    .bind(now(), now() + 2 * DAY).all<{ pid: string; name: string; last: number; id: string; email: string; lang: string }>();
  for (const e of empty.results) {
    await queue(env, site, "pilot", e, { name: e.name, on: e.last });
    await env.DB.prepare("UPDATE pilots SET reminded_for = ? WHERE id = ?").bind(e.last, e.pid).run();
  }
  if (!env.RESEND_API_KEY) return;
  const due = await env.DB.prepare("SELECT id FROM emails WHERE sent_at IS NULL AND send_at <= ? AND tries < 4 AND kind != 'code' ORDER BY send_at LIMIT 15").bind(now()).all<{ id: string }>();
  for (const e of due.results) await send(env, e.id);
}
