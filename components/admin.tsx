"use client";
import { msg } from "@/lib/msg";
import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { api, useMe } from "@/lib/api";
import { Notice } from "./shell";

type Overview = {
  users: number; signups: number; active: number; payers: number; mrr: number; revenue: number; exports: number;
  stats: { day: string; name: string; n: number }[]; sources: { source: string; n: number }[]; mail: { failed: number; waiting: number };
  setup: { email: boolean; postal: boolean; google: boolean; polar: boolean; sandbox: boolean; billing: boolean; stock: boolean; ai: boolean; site: string };
};
type Row = { id: string; email: string; created_at: number; seen_at: number; comp_plan: string | null; paid_plan: string | null; source: string | null; exports: number };
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function Admin() {
  const t = useT();
  const me = useMe();
  const [o, setO] = useState<Overview>(), [error, setError] = useState("");
  const load = useCallback(() => api<Overview>("/admin/overview").then(setO).catch((e) => setError(e.message)), []);
  useEffect(() => { if (me?.user?.admin) void load(); else if (me && !me.user) location.replace("/login?next=/admin"); }, [me, load]);
  if (me?.user && !me.user.admin) return <div className="mx-auto min-h-[60dvh] max-w-6xl px-4 py-20 sm:px-6"><h1 className="display text-5xl">{t("Nothing here")}</h1><p className="mt-4 text-lg">{t("This page is for the owner. If that’s you, add your email to ADMIN_EMAILS in Cloudflare.")}</p></div>;
  if (!o) return <div className="mx-auto min-h-[60dvh] max-w-6xl px-4 py-20 sm:px-6">{error ? <Notice>{error}</Notice> : <p role="status">{t("Counting")}</p>}</div>;
  const sum = (n: string) => o.stats.filter((s) => s.name === n).reduce((a, s) => a + s.n, 0);
  const steps: [string, number][] = [[msg("Visits"), sum("visit")], [msg("Opened a video"), sum("video")], [msg("Signed up"), sum("signup")], [msg("Clips exported"), sum("export-clip")], [msg("Went to checkout"), sum("checkout")], [msg("Paid"), sum("paid")]];
  const top = Math.max(1, ...steps.map((s) => s[1])), goal = 500_000;
  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-12 sm:px-6">
      <div>
        <h1 className="display text-5xl sm:text-6xl">{usd(o.mrr)}</h1>
        <p className="mt-2 text-lg">{t("a month, before fees. The goal is {goal} a month.", { goal: usd(goal) })}</p>
        <div className="mt-4 h-4 overflow-hidden rounded-full bg-gum-soft" role="progressbar" aria-label={t("Progress to the goal")} aria-valuenow={Math.round((o.mrr / goal) * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-cherry" style={{ width: `${Math.min(100, (o.mrr / goal) * 100)}%` }} /></div>
        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4 [&_dd]:text-3xl [&_dd]:font-bold [&_dd]:tabular-nums">
          <div><dt>{t("Earned so far")}</dt><dd>{usd(o.revenue)}</dd></div><div><dt>{t("Paying customers")}</dt><dd>{o.payers}</dd></div><div><dt>{t("Accounts")}</dt><dd>{o.users}</dd></div><div><dt>{t("Active in 30 days")}</dt><dd>{o.active}</dd></div>
        </dl>
      </div>
      <Setup s={o.setup} mail={o.mail} reload={load} />
      <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <section><h2 className="text-2xl font-bold">{t("Last 30 days")}</h2>
          <table className="mt-4 w-full"><caption className="sr-only">{t("Steps from visit to payment")}</caption><tbody>{steps.map(([n, v]) => <tr key={n}><th scope="row" className="w-40 py-1.5 pe-3 text-start font-medium">{n}</th><td><div className="h-7 min-w-1 rounded-e-md bg-gum" style={{ width: `${(v / top) * 100}%` }} /></td><td className="w-20 ps-3 text-end font-bold tabular-nums">{v.toLocaleString("en-US")}</td></tr>)}</tbody></table>
        </section>
        <section><h2 className="text-2xl font-bold">{t("Where sign-ups come from")}</h2>{o.sources.length ? <ul className="mt-4 divide-y divide-line">{o.sources.map((s) => <li key={s.source} className="flex justify-between gap-3 py-2"><span className="truncate">{s.source}</span><b className="tabular-nums">{s.n}</b></li>)}</ul> : <p className="mt-4">{t("No sign-ups yet. Add ?utm_source=tiktok to the links you post, and they show up here.")}</p>}</section>
      </div>
      <Users />
    </div>
  );
}

function Setup({ s, mail, reload }: { s: Overview["setup"]; mail: Overview["mail"]; reload: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; text: string }>();
  const act = async (path: string, done: (r: any) => string) => { setBusy(path); setNote(undefined); try { setNote({ ok: true, text: done(await api(path, {})) }); reload(); } catch (e) { setNote({ ok: false, text: (e as Error).message }); } setBusy(""); };
  const items: [boolean, string, string][] = [
    [s.site.startsWith("https://"), msg("Live address"), s.site],
    [s.email, msg("Email"), s.email ? msg("{waiting} waiting, {failed} failed", { waiting: mail.waiting, failed: mail.failed }) : msg("Add RESEND_API_KEY and EMAIL_FROM")],
    [s.postal, msg("Tips and offers by email"), s.postal ? msg("On") : msg("Add POSTAL_ADDRESS. The law asks for one in promotional emails.")],
    [s.google, msg("Sign in with Google"), s.google ? msg("On") : msg("Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET")],
    [s.polar && s.billing, msg("Payments"), !s.polar ? msg("Add POLAR_ACCESS_TOKEN") : !s.billing ? msg("Token found. Press the button to create the plans.") : s.sandbox ? msg("Test mode, no real money") : msg("Live")],
    [s.ai, msg("Smart picks and scripts"), s.ai ? msg("On") : msg("Add the AI binding")],
    [s.stock, msg("Stock footage"), s.stock ? msg("On") : msg("Add PEXELS_API_KEY (free)")],
  ];
  return (
    <section>
      <h2 className="text-2xl font-bold">{t("Setup")}</h2>
      <ul className="mt-4 grid gap-x-10 sm:grid-cols-2">
        {items.map(([ok, name, text]) => <li key={name} className="flex gap-3 border-t border-line py-3"><svg viewBox="0 0 20 20" className={`mt-1 size-5 shrink-0 ${ok ? "text-ok" : "text-warn"}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={ok ? t("Ready") : t("To do")}>{ok ? <path d="m4 10.5 4 4 8-9" /> : <circle cx="10" cy="10" r="6.5" />}</svg><span className="min-w-0"><b>{name}</b><br /><span className="break-words text-[15px] text-muted">{text}</span></span></li>)}
      </ul>
      <div className="mt-5 flex flex-wrap gap-3">
        <button className="btn btn-main btn-small" disabled={!s.polar || !!busy} onClick={() => act("/admin/billing/setup", (r) => msg("Payments are ready with {products} prices.", { products: r.products }))}>{busy.includes("billing") ? t("Setting up") : s.billing ? t("Set up payments again") : t("Set up payments")}</button>
        <button className="btn btn-line btn-small" disabled={!!busy} onClick={() => act("/admin/trends/refresh", (r) => (r.found ? msg("{found} trends loaded.", { found: r.found }) : msg("None of the trend sources answered. The last list stays in use.")))}>{busy.includes("trends") ? t("Loading") : t("Refresh trends")}</button>
      </div>
      {note && <div className="mt-4 max-w-xl"><Notice tone={note.ok ? "ok" : "warn"}>{note.text}</Notice></div>}
    </section>
  );
}

function Users() {
  const t = useT();
  const [q, setQ] = useState(""), [rows, setRows] = useState<Row[]>(), [error, setError] = useState("");
  const load = useCallback(() => api<{ users: Row[] }>(`/admin/users?q=${encodeURIComponent(q)}`).then((r) => { setRows(r.users); setError(""); }).catch((e) => setError(e.message)), [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const gift = async (id: string, plan: string) => { await api(`/admin/users/${id}/plan`, { plan: plan || null }).catch((e) => setError(e.message)); void load(); };
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-2xl font-bold">{t("People")}</h2><input type="search" aria-label={t("Search by email")} placeholder={t("Search by email")} className="field max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {error && <div className="mt-4"><Notice>{error}</Notice></div>}
      <div className="thin-scroll mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] text-[15px]">
          <thead><tr className="border-b-2 border-line text-start [&_th]:py-2 [&_th]:pe-4"><th>{t("Email")}</th><th>{t("Joined")}</th><th>{t("From")}</th><th className="text-end">{t("Exports")}</th><th>{t("Paying for")}</th><th>{t("Gift a plan")}</th></tr></thead>
          <tbody>{rows?.map((u) => <tr key={u.id} className="border-b border-line [&_td]:py-2 [&_td]:pe-4"><td className="max-w-64 truncate font-medium">{u.email}</td><td className="tabular-nums">{new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td><td>{u.source ?? t("direct")}</td><td className="text-end tabular-nums">{u.exports}</td><td className="capitalize">{u.paid_plan ?? t("nothing")}</td><td><select aria-label={t("Gift a plan to {email}", { email: u.email })} className="field !min-h-9 !w-auto !px-2 text-sm" value={u.comp_plan ?? ""} onChange={(e) => gift(u.id, e.target.value)}><option value="">{t("None")}</option><option value="creator">{t("Creator")}</option><option value="pro">Pro</option><option value="shop">Shop</option></select></td></tr>)}</tbody>
        </table>
        {rows && !rows.length && <p className="py-6">{q ? t("No one with that email.") : t("No accounts yet.")}</p>}
      </div>
    </section>
  );
}
