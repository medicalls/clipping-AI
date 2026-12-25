"use client";
import { useEffect, useState } from "react";
import { api, useConfig, useMe } from "@/lib/api";
import { Link, useDay, useLang, useT } from "@/lib/i18n";
import { PLANS, YOUTUBE } from "@/lib/plans";
import { connect, upload } from "@/lib/youtube";
import { Notice } from "./shell";

type Item = { file: File; title: string; post: string; synthetic: boolean };
type Channel = { id: string; title: string; broken: number };
/** Hands finished clips to YouTube, one every few hours. */
export function Schedule({ items, spoken }: { items: Item[]; spoken: string }) {
  const t = useT(), ui = useLang(), day = useDay(), me = useMe(), config = useConfig(), plan = PLANS[me?.plan ?? "free"];
  const [open, setOpen] = useState(false), [channels, setChannels] = useState<Channel[]>(), [ready, setReady] = useState(false), [channel, setChannel] = useState(""), [first, setFirst] = useState(""), [every, setEvery] = useState(24), [at, setAt] = useState(-1), [ratio, setRatio] = useState(0), [done, setDone] = useState<{ url: string; at: number }[]>([]), [error, setError] = useState("");
  const load = async () => { const d = await api<{ channels: Channel[]; youtube: boolean }>("/pilots"); const fine = d.channels.filter((c) => !c.broken); setReady(d.youtube); setChannels(fine); if (fine[0]) setChannel((c) => c || fine[0].id); return fine.length > 0; };
  useEffect(() => { if (open && plan.pilots) load().catch((e) => setError(e.message)); }, [open]); // eslint-disable-line
  useEffect(() => { const d = new Date(Date.now() + 3_600_000); d.setMinutes(0, 0, 0); setFirst(new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)); }, []);
  const go = async () => {
    setError("");
    try {
      for (let i = done.length; i < items.length; i++) {
        setAt(i); setRatio(0);
        const when = new Date(first).getTime() + i * every * 3_600_000, x = items[i];
        const url = await upload(channel, { blob: x.file, title: x.title, post: x.post, at: when, lang: spoken || ui, synthetic: x.synthetic }, setRatio);
        await api("/pilots/posts", { at: when, title: x.title, post: x.post, url }).catch(() => {});
        setDone((d) => [...d, { url, at: when }]);
      }
    } catch (e) { setError((e as Error).message); }
    setAt(-1);
  };
  if (!YOUTUBE && !config?.youtube) return null;
  if (!open) return <button className="btn btn-line w-full" onClick={() => setOpen(true)}>{items.length > 1 ? t("Schedule them on YouTube") : t("Schedule it on YouTube")}</button>;
  if (!plan.pilots) return <p>{t("Scheduling comes with the paid plans.")} <Link href="/pricing" target="_blank" className="underline underline-offset-4">{t("See plans")}</Link></p>;
  if (!channels) return error ? <Notice>{t(error)}</Notice> : <p role="status">{t("One moment")}</p>;
  if (!ready) return <p>{t("Posting to YouTube isn’t switched on yet. Your videos are made and dated here, ready to download.")}</p>;
  if (done.length === items.length) return <div><Notice tone="ok">{t("YouTube has them and will post them on time.")}</Notice><ul className="mt-3 space-y-1">{done.map((d) => <li key={d.url}><a className="underline underline-offset-4" target="_blank" rel="noopener" href={d.url}>{day(d.at, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</a></li>)}</ul></div>;
  return (
    <div className="space-y-3 rounded-2xl bg-gum-soft p-4">
      {channels.length ? <label className="block font-medium">{t("Channel")}<select className="field mt-1.5" value={channel} onChange={(e) => setChannel(e.target.value)}>{channels.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label> : <button className="btn btn-line w-full" onClick={() => void connect(load)}>{t("Connect your YouTube channel")}</button>}
      <div className="grid gap-3 sm:grid-cols-2"><label className="block font-medium">{items.length > 1 ? t("First one") : t("When")}<input type="datetime-local" className="field mt-1.5" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        {items.length > 1 && <label className="block font-medium">{t("Then one every")}<select className="field mt-1.5" value={every} onChange={(e) => setEvery(Number(e.target.value))}>{[4, 8, 12, 24, 48].filter((h) => h >= plan.everyHours).map((h) => <option key={h} value={h}>{t("{n} hours", { n: h })}</option>)}</select></label>}</div>
      {error && <Notice>{t(error)}</Notice>}
      <button className="btn btn-main w-full" disabled={at >= 0 || !channel || !first} onClick={() => void go()}>{at >= 0 ? t("Sending {n} of {all}, {percent}%", { n: at + 1, all: items.length, percent: Math.round(ratio * 100) }) : t("Schedule")}</button>
    </div>
  );
}
