"use client";
import { Link, useLang, usePlace, useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { api, ApiError, track, useConfig, useMe } from "@/lib/api";
import { LAUNCH, PLANS, type Interval, type PlanId } from "@/lib/plans";
import { Notice } from "./shell";

export function Pricing({ heading: H = "h2" }: { heading?: "h1" | "h2" }) {
  const t = useT();
  const lang = useLang(), at = usePlace(), me = useMe(), config = useConfig();
  const [interval, setInterval] = useState<Interval>("month"), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const seats = config?.launch ?? 0;

  const buy = async (plan: PlanId, every: Interval, half = false) => {
    const wish = `${at("/pricing")}?buy=${plan}-${every}${half ? "-half" : ""}`;
    if (!me?.user) { location.href = `${at("/login")}?next=${encodeURIComponent(wish)}`; return; }
    setBusy(plan); setError("");
    try { location.href = (await api("/billing/checkout", { plan, interval: every, launch: half, lang })).url; }
    catch (e) { if ((e as ApiError).code === "has-plan") { location.href = at("/account"); return; } setError((e as Error).message); setBusy(""); }
  };
  // Finishes the purchase someone started before signing in.
  useEffect(() => {
    const wish = new URLSearchParams(location.search).get("buy")?.split("-");
    if (!wish || !me?.user || !(wish[0] in PLANS)) return;
    history.replaceState(null, "", at("/pricing"));
    void buy(wish[0] as PlanId, wish[1] === "month" ? "month" : "year", wish[2] === "half");
  }, [me?.user?.id]); // eslint-disable-line

  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24" id="pricing">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div><H className="display text-4xl sm:text-6xl">{t("Pick a plan, not credits")}</H><p className="mt-4 max-w-xl text-lg">{t("Load as many videos as you like, as long as you like. You only count what you finish and keep.")}</p></div>
        <div className="flex rounded-control bg-gum-soft p-1" role="group" aria-label={t("Billing period")}>
          {(["month", "year"] as const).map((i) => <button key={i} onClick={() => setInterval(i)} aria-pressed={interval === i} className={`min-h-11 rounded-lg px-4 font-semibold ${interval === i ? "bg-cola text-milk" : ""}`}>{i === "month" ? t("Monthly") : t("Yearly, save over a third")}</button>)}
        </div>
      </div>
      {error && <div className="mt-6 max-w-xl"><Notice>{error}</Notice></div>}

      {config?.billing && seats > 0 && (
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-frame bg-cherry px-6 py-6 text-milk sm:px-9">
          <p className="display text-5xl">{t("Half price")}</p>
          <p className="min-w-60 flex-1 text-lg leading-snug">{t("For your first {months} months, on any monthly plan. The first {seats} customers get it, and {left} places are left.", { months: LAUNCH.months, seats: LAUNCH.seats, left: seats })}</p>
        </div>
      )}

      <div className="mt-10 grid gap-y-10 md:grid-cols-2 xl:grid-cols-[0.85fr_1.1fr_1fr_1fr]">
        {(Object.values(PLANS)).map((p) => {
          const main = p.id === "creator", half = !!config?.billing && seats > 0 && interval === "month" && p.id !== "free", mine = me?.user && me.plan === p.id;
          return (
            <div key={p.id} className={`flex flex-col px-6 py-8 ${main ? "rounded-frame bg-gum xl:-my-3 xl:py-11" : "border-t-4 border-line md:border-t-0"}`}>
              <h3 className="text-2xl font-bold">{t(p.name)}</h3>
              <p className="mt-1 min-h-12">{t(p.pitch)}</p>
              <p className="mt-4 flex items-baseline gap-2"><span className="display text-6xl">{t("${price}", { price: half ? p.month / 2 : interval === "year" ? p.year / 12 : p.month })}</span><span className="font-medium">{p.id === "free" ? t("for good") : t("a month")}</span></p>
              <p className="mt-1 min-h-6 text-[15px]">{p.id !== "free" && (interval === "year" ? t("${year} billed once a year", { year: p.year }) : half ? t("for {months} months, then ${month}", { months: LAUNCH.months, month: p.month }) : t("Billed monthly, cancel any time"))}</p>
              <ul className="mt-6 mb-8 space-y-2.5">
                {p.features.map((f) => <li key={f} className="flex gap-2.5 leading-snug"><svg viewBox="0 0 20 20" className="mt-0.5 size-4.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4 10.5 4 4 8-9" /></svg>{t(f)}</li>)}
              </ul>
              {mine ? <Link href="/account" className="btn btn-line mt-auto">{t("Your plan")}</Link>
                : p.id === "free" ? <Link href="/studio" className="btn btn-line mt-auto">{t("Start clipping")}</Link>
                : <button className={`btn mt-auto ${main ? "btn-main" : "bg-cola text-milk hover:bg-cola-2"}`} disabled={!!busy} onClick={() => { track("pricing"); void buy(p.id, interval, half); }}>{busy === p.id ? t("Opening checkout") : t("Get {name}", { name: p.name })}</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
