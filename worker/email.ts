import { FOUNDING, PLANS, REFERRAL, type PlanId } from "../lib/plans";
import { BRAND, DAY, esc, foundingLeft, month, now, randomId, setting, sha256, type Env } from "./lib";

type Mail = { subject: string; title: string; body: string[]; button?: [string, string]; tips?: boolean };

export const mails = {
  code: (code: string): Mail => ({
    subject: `${code} is your ${BRAND.name} code`, title: "Your sign-in code",
    body: [`<span style="font-size:34px;font-weight:800;letter-spacing:6px">${code}</span>`, "It works for 10 minutes. If you didn't ask for it, ignore this email and nothing will happen."],
  }),
  // The five below follow the launch plan's email sequence. It stops as soon as someone buys.
  welcome: (site: string): Mail => ({
    subject: "Feed me a video", title: "Feed me a video", tips: true,
    body: ["Welcome to Loudcut. Pick one long video you already have. Drop it in and you'll see the best moments, each with a reason. Your video stays on your device."],
    button: ["Choose a video", `${site}/studio`],
  }),
  nudge: (site: string): Mail => ({
    subject: "Got a video from last month?", title: "An old video works well", tips: true,
    body: ["You don't need to record anything new. An old podcast, webinar or stream works well, as long as people are talking.", "If something didn't work when you tried, reply and tell me what happened."],
    button: ["Try an old video", `${site}/studio`],
  }),
  open: (site: string): Mail => ({
    subject: "Three ways to open that clip", title: "Three ways to open that clip", tips: true,
    body: ["Start in the middle. Say the strange bit first. Or ask a question and answer it last.", "Change the opening of your clip and post both versions a few days apart."],
    button: ["Open my clips", `${site}/studio`],
  }),
  left: (site: string, used: number): Mail => ({
    subject: "One free export left this month", title: "One free export left", tips: true,
    body: [`You've exported ${used} clips. Your free plan has one more this month, then starts again on the 1st. Creator is $${PLANS.creator.month} a month, with no watermark and no credits to count.`],
    button: ["See plans", `${site}/pricing`],
  }),
  founding: (site: string): Mail => ({
    subject: `$${FOUNDING.price} for your first year`, title: `$${FOUNDING.price} for your first year`, tips: true,
    body: [`The first ${FOUNDING.seats} customers get a year of Loudcut Creator for $${FOUNDING.price}, and a direct line to me. After that it's $${PLANS.creator.year} a year, and you can cancel any time. Reply to this email and I'll answer it myself.`, BRAND.founder],
    button: ["Become a founding customer", `${site}/pricing`],
  }),
  limit: (site: string, code: string): Mail => ({
    subject: "You've used this month's free exports", title: "That's all 5 for this month", tips: true,
    body: [
      `Your free exports come back on the 1st. If you'd rather not wait, Creator gives you ${PLANS.creator.exports} a month without the Loudcut mark, for $${PLANS.creator.month} a month or $${PLANS.creator.year} a year.`,
      `Or share your link. Each friend who exports a clip gives you both ${REFERRAL.bonus} more free exports a month: <a href="${site}/?ref=${code}">${site}/?ref=${code}</a>`,
    ], button: ["See plans", `${site}/pricing`],
  }),
  paid: (site: string, plan: PlanId): Mail => ({
    subject: `${PLANS[plan].name} is on`, title: `You're on ${PLANS[plan].name}`,
    body: [`You now have ${PLANS[plan].exports} exports a month with no Loudcut mark. Clips you already made can be exported again without it.`, "The receipt comes separately from Polar, who handles our payments. You can change or cancel your plan from your account page at any time."],
    button: ["Open the studio", `${site}/studio`],
  }),
  failed: (site: string): Mail => ({
    subject: "Your payment didn't go through", title: "Your card was declined",
    body: ["The bank turned down your last Loudcut payment. It will be tried again over the next days, and your plan keeps working for now.", "Updating the card usually fixes it."],
    button: ["Update your card", `${site}/account`],
  }),
  canceled: (site: string, until: number): Mail => ({
    subject: "Your plan is canceled", title: "Canceled, and nothing more to pay",
    body: [`You keep everything until ${date(until)}. After that you're on the free plan, and you won't be charged again.`, "If something was missing or didn't work, reply and tell me. It decides what gets built next."],
    button: ["Change your mind", `${site}/account`],
  }),
  renewal: (site: string, amount: number, on: number): Mail => ({
    subject: `Your yearly plan renews on ${date(on)}`, title: "A heads-up before you're charged",
    body: [`Your Loudcut plan renews on ${date(on)} for $${(amount / 100).toFixed(2)}, plus tax where it applies.`, "Want to keep going? There's nothing to do. If not, cancel in one click before that date."],
    button: ["Manage your plan", `${site}/account`],
  }),
};
const date = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export const unsubscribeLink = async (env: Env, site: string, userId: string) => `${site}/api/unsubscribe?u=${userId}&k=${await signature(env, userId)}`;
export async function signature(env: Env, userId: string) {
  let secret = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'secret'").first<{ value: string }>())?.value;
  if (!secret) {
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('secret', ?)").bind(randomId(32)).run();
    secret = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'secret'").first<{ value: string }>())!.value;
  }
  return (await sha256(`${secret}:${userId}`)).slice(0, 32);
}

function layout(m: Mail, unsubscribe?: string, postal?: string) {
  const p = m.body.map((b) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55">${b}</p>`).join("");
  const b = m.button ? `<p style="margin:28px 0 8px"><a href="${m.button[1]}" style="background:#D3002D;color:#FFF7FA;text-decoration:none;font-weight:700;font-size:16px;padding:14px 22px;border-radius:10px;display:inline-block">${esc(m.button[0])}</a></p>` : "";
  const u = unsubscribe ? `<br><a href="${unsubscribe}" style="color:#7A4654">Stop these tips</a><br>${esc(postal ?? "")}` : "";
  return `<!doctype html><html><body style="margin:0;background:#FFE3F1;padding:32px 16px;font-family:Onest,Segoe UI,Helvetica,Arial,sans-serif;color:#2E0713"><table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#FFF7FA;border-radius:20px"><tr><td style="padding:36px 32px"><h1 style="margin:0 0 20px;font-size:28px;line-height:1.15">${esc(m.title)}</h1>${p}${b}</td></tr></table><p style="text-align:center;font-size:13px;color:#7A4654;margin:20px 0">${BRAND.name}. ${BRAND.tagline}${u}</p></body></html>`;
}

export async function queue(env: Env, site: string, kind: keyof typeof mails, to: { id: string | null; email: string; tips?: number }, m: Mail, delay = 0) {
  // Anti-spam law asks for a postal address in promotional email, so tips wait until one is set.
  if (m.tips && (to.tips === 0 || !env.POSTAL_ADDRESS)) return null;
  // One of these a month, even when several exports finish at the same moment.
  const id = kind === "left" || kind === "limit" ? `${kind}-${to.id}-${month()}` : randomId();
  const html = layout(m, m.tips && to.id ? await unsubscribeLink(env, site, to.id) : undefined, env.POSTAL_ADDRESS);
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
    (await env.DB.prepare(`SELECT u.id, u.email, u.tips FROM users u WHERE ${free} AND ${where} LIMIT 10`).bind(now() - from * DAY, now() - to * DAY).all<{ id: string; email: string; tips: number }>()).results;
  if (env.POSTAL_ADDRESS) {
    for (const u of await find(`${unsent("nudge")} AND u.created_at BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM exports e WHERE e.user_id = u.id)`, 4, 1)) await queue(env, site, "nudge", u, mails.nudge(site));
    for (const u of await find(`${unsent("open")} AND (SELECT MIN(created_at) FROM exports e WHERE e.user_id = u.id AND e.kind = 'clip') BETWEEN ? AND ?`, 4, 1)) await queue(env, site, "open", u, mails.open(site));
    if ((await setting(env, "catalog")) && (await foundingLeft(env)) > 0) for (const u of await find(`${unsent("founding")} AND u.created_at BETWEEN ? AND ?`, 14, 7)) await queue(env, site, "founding", u, mails.founding(site));
  }

  const renewing = await env.DB.prepare(
    `SELECT s.id sid, s.amount, s.period_end, s.founding, u.id, u.email FROM subscriptions s JOIN users u ON u.id = s.user_id
     WHERE s.interval = 'year' AND s.status = 'active' AND s.canceling = 0 AND s.period_end BETWEEN ? AND ? AND (s.reminded_for IS NULL OR s.reminded_for != s.period_end) LIMIT 20`)
    .bind(now(), now() + 7 * DAY).all<{ sid: string; amount: number; period_end: number; founding: number; id: string; email: string }>();
  for (const r of renewing.results) {
    // The founding price is for the first year, so the reminder states the price that will be charged.
    await queue(env, site, "renewal", r, mails.renewal(site, r.founding ? PLANS.creator.year * 100 : r.amount, r.period_end));
    await env.DB.prepare("UPDATE subscriptions SET reminded_for = period_end WHERE id = ?").bind(r.sid).run();
  }
  if (!env.RESEND_API_KEY) return;
  const due = await env.DB.prepare("SELECT id FROM emails WHERE sent_at IS NULL AND send_at <= ? AND tries < 4 AND kind != 'code' ORDER BY send_at LIMIT 15").bind(now()).all<{ id: string }>();
  for (const e of due.results) await send(env, e.id);
}
