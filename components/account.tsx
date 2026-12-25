"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, refreshMe, useMe, type Kit, type Me } from "@/lib/api";
import { PLANS, REFERRAL } from "@/lib/plans";
import { STYLE_NAMES } from "./landing";
import { Notice } from "./shell";

const day = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/** Logos are shrunk in the browser and kept inside the account, so no file storage is needed. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), k = Math.min(1, 360 / img.width, 180 / img.height);
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/webp", 0.9);
  if (url.length > 89_000) throw new Error("This logo has too much detail. Try a simpler or smaller image.");
  return url;
}

export function Account() {
  const me = useMe();
  useEffect(() => { if (me && !me.user) location.replace("/login?next=/account"); }, [me]);
  if (!me?.user) return <p className="mx-auto min-h-[60dvh] max-w-4xl px-4 py-20 sm:px-6" role="status">Opening your account</p>;
  return (
    <div className="mx-auto max-w-4xl space-y-14 px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><h1 className="display text-5xl sm:text-6xl">Your account</h1><p className="mt-3 truncate">{me.user.email}</p></div>
        <div className="flex gap-2">{me.user.admin && <Link href="/admin" className="btn btn-line btn-small">Admin</Link>}<button className="btn btn-line btn-small" onClick={async () => { await api("/auth/signout", {}).catch(() => {}); location.href = "/"; }}>Sign out</button></div>
      </div>
      <Plan me={me} />
      {me.plan === "free" && <Invite code={me.user.referral} friends={me.referrals} />}
      <Channel me={me} />
      <Kits key={me.plan} me={me} />
      <Leave me={me} />
    </div>
  );
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  return <div><p className="flex justify-between gap-3"><span>{label}</span><b className="tabular-nums">{used} of {limit}</b></p><div className="mt-2 h-3 overflow-hidden rounded-full bg-milk" role="progressbar" aria-label={label} aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit}><div className="h-full rounded-full bg-cherry" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} /></div></div>;
}

function Plan({ me }: { me: Me }) {
  const [waiting, setWaiting] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const s = me.subscription;
  // Coming back from checkout: the payment message usually lands within seconds, so look for it for a minute.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("paid")) return;
    setWaiting(true);
    let n = 0;
    const t = setInterval(async () => { const m = await refreshMe(); if (m?.subscription || ++n > 30) { clearInterval(t); if (m?.subscription) { setWaiting(false); history.replaceState(null, "", "/account"); } } }, 2000);
    return () => clearInterval(t);
  }, []);
  const portal = async () => { setBusy(true); setError(""); try { location.href = (await api("/billing/portal", {})).url; } catch (e) { setError((e as Error).message); setBusy(false); } };
  return (
    <section className="rounded-frame bg-gum p-6 sm:p-9">
      {waiting && !s && <div className="mb-6"><Notice tone="ok">Thank you. Your payment is being confirmed, and your plan turns on here within a minute.</Notice></div>}
      {s?.status === "past_due" && <div className="mb-6"><Notice>Your last payment didn’t go through. Update your card to keep your plan.</Notice></div>}
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <h2 className="display text-4xl">{PLANS[me.plan].name}</h2>
          <p className="mt-2 max-w-md">{s ? s.canceling ? `Canceled. You keep it until ${day(s.periodEnd)} and won’t be charged again.` : `Renews on ${day(s.periodEnd)} for $${((s.founding && s.interval === "year" ? PLANS[s.plan].year * 100 : s.amount) / 100).toFixed(2)}, plus tax where it applies.` : me.comped ? "A gift from us. There’s nothing to pay." : "Free for good, with a small Loudcut mark on each clip."}</p>
        </div>
        {s ? <button className="btn bg-cola text-milk hover:bg-cola-2" disabled={busy} onClick={portal}>{busy ? "Opening" : s.canceling ? "Restart or see receipts" : "Change, cancel or see receipts"}</button> : !me.comped && <Link href="/pricing" className="btn btn-main">See plans</Link>}
      </div>
      {error && <div className="mt-5"><Notice>{error}</Notice></div>}
      <div className="mt-8 grid gap-6 sm:grid-cols-2"><Meter label="Exports this month" {...me.clips} /><Meter label="Topic videos this month" {...me.topics} /></div>
    </section>
  );
}

function Invite({ code, friends }: { code: string; friends: number }) {
  const [copied, setCopied] = useState(false), link = `${location.origin}/?ref=${code}`;
  return (
    <section>
      <h2 className="text-2xl font-bold">Invite a friend, get more free exports</h2>
      <p className="mt-2 max-w-2xl">When a friend signs up with your link and exports a clip, you both get {REFERRAL.bonus} more exports every month. It works for up to {REFERRAL.max} friends. {friends > 0 && <b>{friends} so far.</b>}</p>
      <div className="mt-4 flex max-w-xl gap-2"><input readOnly aria-label="Your invite link" className="field" value={link} onFocus={(e) => e.target.select()} /><button className="btn btn-main shrink-0" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</button></div>
    </section>
  );
}

function Channel({ me }: { me: Me }) {
  const [topics, setTopics] = useState(me.user!.profile.topics ?? ""), [state, setState] = useState("");
  const save = async (e: React.FormEvent) => { e.preventDefault(); try { await api("/me", { topics }, "PATCH"); await refreshMe(); setState("Saved"); } catch (x) { setState((x as Error).message); } };
  return (
    <section>
      <h2 className="text-2xl font-bold"><label htmlFor="topics">What’s your channel about?</label></h2>
      <p className="mt-2 max-w-2xl">Loudcut uses this to choose moments your viewers care about.</p>
      <form onSubmit={save} className="mt-4 max-w-xl space-y-3"><textarea id="topics" rows={3} maxLength={400} className="field py-3" value={topics} onChange={(e) => { setTopics(e.target.value); setState(""); }} placeholder="Running a small soap business, pricing, craft fairs" /><div className="flex items-center gap-4"><button className="btn btn-line btn-small">Save</button><span role="status">{state}</span></div></form>
    </section>
  );
}

function Kits({ me }: { me: Me }) {
  const max = PLANS[me.plan].brandKits;
  const [kits, setKits] = useState<Kit[]>(me.user!.profile.kits ?? []), [state, setState] = useState(""), [error, setError] = useState("");
  const change = (id: string, p: Partial<Kit>) => { setKits((k) => k.map((x) => (x.id === id ? { ...x, ...p } : x))); setState(""); };
  const save = async () => { setError(""); try { await api("/me", { kits }, "PATCH"); await refreshMe(); setState("Saved"); } catch (e) { setError((e as Error).message); } };
  return (
    <section>
      <h2 className="text-2xl font-bold">{max > 1 ? "Brand kits" : "Brand kit"}</h2>
      {!max ? <p className="mt-2 max-w-2xl">Put your logo and color on every clip. It’s part of <Link href="/pricing" className="underline underline-offset-4">Creator and Pro</Link>.</p> : <>
        <p className="mt-2 max-w-2xl">Your logo, highlight color and caption style, ready to pick in the studio.</p>
        <ul className="mt-5 space-y-4">
          {kits.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-4 rounded-2xl bg-gum-soft p-4">
              <label className="grid h-16 w-28 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl bg-cola text-sm text-milk focus-within:outline-3 focus-within:outline-cherry">
                {k.logo ? <img src={k.logo} alt="Logo" className="max-h-14 max-w-24" /> : "Add logo"}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { change(k.id, { logo: await shrink(f) }); setError(""); } catch (x) { setError((x as Error).message || "This image couldn’t be read."); } }} />
              </label>
              <input aria-label="Name" className="field min-w-40 flex-1" placeholder="Name" maxLength={40} value={k.name} onChange={(e) => change(k.id, { name: e.target.value })} />
              <label className="flex items-center gap-2">Color<input type="color" value={k.accent} onChange={(e) => change(k.id, { accent: e.target.value })} className="h-11 w-14 rounded-lg" /></label>
              <select aria-label="Caption style" className="field !w-auto" value={k.captions} onChange={(e) => change(k.id, { captions: e.target.value as Kit["captions"] })}>{STYLE_NAMES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
              <button className="btn btn-small btn-line" onClick={() => { setKits(kits.filter((x) => x.id !== k.id)); setState(""); }}>Remove</button>
            </li>
          ))}
        </ul>
        {error && <div className="mt-4 max-w-xl"><Notice>{error}</Notice></div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {kits.length < max && <button className="btn btn-line btn-small" onClick={() => { setKits([...kits, { id: crypto.randomUUID(), name: "", accent: "#FFE14A", captions: "loud", logo: null }]); setState(""); }}>Add a kit</button>}
          <button className="btn btn-main btn-small" onClick={save}>Save</button><span role="status">{state}</span>
        </div>
      </>}
    </section>
  );
}

function Leave({ me }: { me: Me }) {
  const [sure, setSure] = useState(false), [error, setError] = useState("");
  const remove = async () => { setError(""); try { await api("/me", undefined, "DELETE"); location.href = "/"; } catch (e) { setError((e as Error).message); } };
  return (
    <section className="border-t-2 border-line pt-10">
      <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-cherry" checked={me.user!.tips} onChange={async (e) => { await api("/me", { tips: e.target.checked }, "PATCH").catch(() => {}); void refreshMe(); }} />Send me occasional tips by email</label>
      <div className="mt-6">
        {sure ? <div className="space-y-4"><p className="max-w-xl">This removes your account, usage and settings for good. The clips you downloaded stay yours.</p><div className="flex gap-3"><button className="btn btn-main btn-small" onClick={remove}>Delete my account</button><button className="btn btn-line btn-small" onClick={() => setSure(false)}>Keep it</button></div></div>
          : <button className="py-2 underline underline-offset-4" onClick={() => setSure(true)}>Delete my account</button>}
        {error && <div className="mt-4 max-w-xl"><Notice>{error}</Notice></div>}
      </div>
    </section>
  );
}
