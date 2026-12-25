"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, track, useConfig, useMe } from "@/lib/api";
import { FOUNDING, PLANS, type Interval, type PlanId } from "@/lib/plans";
import { Notice } from "./shell";

export function Pricing({ heading: H = "h2" }: { heading?: "h1" | "h2" }) {
  const me = useMe(), config = useConfig();
  const [interval, setInterval] = useState<Interval>("year"), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const seats = config?.founding ?? 0;

  const buy = async (plan: PlanId, every: Interval, founding = false) => {
    const wish = `/pricing?buy=${plan}-${every}${founding ? "-founding" : ""}`;
    if (!me?.user) { location.href = `/login?next=${encodeURIComponent(wish)}`; return; }
    setBusy(plan + founding); setError("");
    try { location.href = (await api("/billing/checkout", { plan, interval: every, founding })).url; }
    catch (e) { if ((e as ApiError).code === "has-plan") { location.href = "/account"; return; } setError((e as Error).message); setBusy(""); }
  };
  // Finishes the purchase someone started before signing in.
  useEffect(() => {
    const wish = new URLSearchParams(location.search).get("buy")?.split("-");
    if (!wish || !me?.user || !(wish[0] in PLANS)) return;
    history.replaceState(null, "", "/pricing");
    void buy(wish[0] as PlanId, wish[1] === "month" ? "month" : "year", wish[2] === "founding");
  }, [me?.user?.id]); // eslint-disable-line

  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24" id="pricing">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div><H className="display text-4xl sm:text-6xl">No credits to count</H><p className="mt-4 max-w-xl text-lg">Load as many videos as you like, as long as you like. You only count the clips you export.</p></div>
        <div className="flex rounded-control bg-gum-soft p-1" role="group" aria-label="Billing period">
          {(["month", "year"] as const).map((i) => <button key={i} onClick={() => setInterval(i)} aria-pressed={interval === i} className={`min-h-11 rounded-lg px-4 font-semibold ${interval === i ? "bg-cola text-milk" : ""}`}>{i === "month" ? "Monthly" : "Yearly, save over 35%"}</button>)}
        </div>
      </div>
      {error && <div className="mt-6 max-w-xl"><Notice>{error}</Notice></div>}

      {config?.billing && seats > 0 && (
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5 rounded-frame bg-cherry px-6 py-7 text-milk sm:px-9">
          <p className="display text-6xl">${FOUNDING.price}</p>
          <div className="min-w-60 flex-1"><p className="text-xl font-bold">Be one of the first {FOUNDING.seats}</p><p className="mt-1 max-w-lg leading-snug">A full first year of Creator for ${FOUNDING.price}, and a direct line to the person building it. Then ${PLANS.creator.year} a year. {seats} {seats === 1 ? "place" : "places"} left.</p></div>
          <button className="btn bg-milk text-cola hover:bg-gum-soft" disabled={!!busy} onClick={() => buy("creator", "year", true)}>{busy === "creatortrue" ? "Opening checkout" : "Become a founding member"}</button>
        </div>
      )}

      <div className="mt-10 grid gap-y-10 lg:grid-cols-[1fr_1.15fr_1fr]">
        {(Object.values(PLANS)).map((p) => {
          const main = p.id === "creator", mine = me?.user && me.plan === p.id;
          return (
            <div key={p.id} className={`flex flex-col px-6 py-8 sm:px-9 ${main ? "rounded-frame bg-gum lg:-my-3 lg:py-11" : "border-t-4 border-line lg:border-t-0"}`}>
              <h3 className="text-2xl font-bold">{p.name}</h3>
              <p className="mt-1 min-h-12">{p.pitch}</p>
              <p className="mt-4 flex items-baseline gap-2"><span className="display text-6xl">${interval === "year" ? p.year / 12 : p.month}</span><span className="font-medium">{p.id === "free" ? "for good" : "a month"}</span></p>
              <p className="mt-1 min-h-6 text-[15px]">{p.id !== "free" && (interval === "year" ? `$${p.year} billed once a year` : "Billed monthly, cancel any time")}</p>
              <ul className="mt-6 mb-8 space-y-2.5">
                {p.features.map((f) => <li key={f} className="flex gap-2.5 leading-snug"><svg viewBox="0 0 20 20" className="mt-0.5 size-4.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4 10.5 4 4 8-9" /></svg>{f}</li>)}
              </ul>
              {mine ? <Link href="/account" className="btn btn-line mt-auto">Your plan</Link>
                : p.id === "free" ? <Link href="/studio" className="btn btn-line mt-auto">Start clipping</Link>
                : <button className={`btn mt-auto ${main ? "btn-main" : "bg-cola text-milk hover:bg-cola-2"}`} disabled={!!busy} onClick={() => { track("pricing"); void buy(p.id, interval); }}>{busy === p.id + "false" ? "Opening checkout" : `Get ${p.name}`}</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
