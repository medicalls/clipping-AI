"use client";
import { msg } from "@/lib/msg";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, refreshMe, track, useConfig, useMe } from "@/lib/api";
import type { Music } from "@/lib/engine/music";
import type { Aspect, CaptionStyle } from "@/lib/engine/types";
import { VOICE_LANGS, VOICES } from "@/lib/engine/voice";
import { Link, useDay, useLang, useNumber, useT } from "@/lib/i18n";
import { makeVideo, type MakeScene } from "@/lib/make";
import { PLANS, YOUTUBE } from "@/lib/plans";
import { connect, upload } from "@/lib/youtube";
import { Choice, MUSIC } from "./ad";
import { fileName, save } from "./export";
import { STYLE_NAMES } from "./landing";
import { Mouth } from "./mouth";
import { Notice } from "./shell";
import { SignIn } from "./signin";

type Network = "youtube" | "tiktok" | "instagram";
type Config = { topic: string; angle: string; trends: boolean; lang: string; seconds: number; every: number; from: number; to: number; zone: string; start: number; network: Network; channel: string; approve: boolean; voice: string; captions: CaptionStyle; aspect: Aspect; music: Music; accent: string };
type Pilot = { id: string; name: string; config: Config };
type Post = { id: string; pilot: string | null; at: number; status: "written" | "scheduled" | "saved"; title: string; post: string; scenes: { say: string; show: string }[]; url: string | null };
type Channel = { id: string; network: Network; title: string; broken: number };
type Data = { pilots: Pilot[]; posts: Post[]; channels: Channel[]; youtube: boolean };
export const NETWORKS: Record<Network, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" };
const LENGTHS = [20, 35, 60, 90, 180, 300], GAPS = [4, 8, 12, 24, 48, 72, 168];
const fresh = (lang: string, every: number): Config => ({ topic: "", angle: "", trends: false, lang, seconds: 35, every, from: 8, to: 21, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, start: 0, network: "youtube", channel: "", approve: true, voice: "F1", captions: "loud", aspect: "9:16", music: "bounce", accent: "#FFE14A" });
const useSpan = () => { const t = useT(); return (s: number) => (s < 60 ? t("{n} seconds", { n: s }) : s === 60 ? t("1 minute") : t("{n} minutes", { n: s / 60 })); };
const useGap = () => { const t = useT(); return (h: number) => (h === 24 ? t("Every day") : h < 24 ? t("Every {n} hours", { n: h }) : h === 168 ? t("Every week") : t("Every {n} days", { n: h / 24 })); };

export function Autopilot() {
  const t = useT(), lang = useLang(), me = useMe(), rights = PLANS[me?.plan ?? "free"];
  const [data, setData] = useState<Data>(), [editing, setEditing] = useState<Pilot | "new">(), [error, setError] = useState("");
  const load = useCallback(async () => { const d = await api<Data>("/pilots"); setData(d); return d; }, []);
  useEffect(() => { if (me?.user) load().catch((e) => setError(e.message)); }, [me?.user?.id]); // eslint-disable-line

  const head = <><h1 className="display max-w-4xl text-4xl sm:text-6xl">{YOUTUBE || data?.youtube ? t("Post while you’re busy elsewhere") : t("Make a week of videos in one sitting")}</h1><p className="mt-5 max-w-2xl text-lg text-milk/85">{YOUTUBE || data?.youtube ? t("Pick a subject, how often and how long. Loudcut writes the videos, makes them here and hands them to YouTube with a date. YouTube posts each one on time, even when your computer is off.") : t("Pick a subject, how often and how long. Loudcut writes the videos and makes them here, each with the day and hour to post it.")}</p></>;
  const shell = "mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-6 sm:pt-8";
  if (!me) return <div className={shell}>{head}</div>;
  if (!me.user) return <div className={shell}>{head}<div className="mt-8 max-w-md rounded-frame bg-milk p-6 text-cola"><h2 className="mb-4 text-xl font-bold">{t("Sign in to start")}</h2><SignIn next="/studio/autopilot" onDone={() => {}} /></div></div>;
  if (!rights.pilots) return <div className={shell}>{head}<div className="mt-8 max-w-2xl rounded-frame bg-gum p-6 text-cola sm:p-8"><h2 className="text-2xl font-bold">{t("Autopilot comes with the paid plans")}</h2><p className="mt-2">{t("Creator posts one video a day. Pro runs five channels, with a video every 4 hours.")}</p><Link href="/pricing" className="btn btn-main mt-5">{t("See plans")}</Link></div></div>;
  return (
    <div className={shell}>
      {head}
      {error && <div className="mt-6"><Notice>{t(error)}</Notice></div>}
      {data && (editing || !data.pilots.length
        ? <Setup key={editing === "new" || !editing ? "new" : editing.id} pilot={editing === "new" ? undefined : editing} data={data} every={rights.everyHours} lang={lang} reload={load} onCancel={data.pilots.length ? () => setEditing(undefined) : undefined} onSaved={async () => { await load(); setEditing(undefined); }} />
        : <div className="mt-10 space-y-8">
          {data.pilots.map((p) => <Series key={p.id} pilot={p} data={data} setData={setData} onEdit={() => setEditing(p)} onRemoved={() => void load()} />)}
          {data.pilots.length < rights.pilots ? <button className="btn btn-dark" onClick={() => setEditing("new")}>{t("Add another autopilot")}</button> : <p className="text-[15px] text-milk/80">{t("Autopilots on your plan: {n}.", { n: rights.pilots })}</p>}
        </div>)}
    </div>
  );
}

function Setup({ pilot, data, every, lang, reload, onCancel, onSaved }: { pilot?: Pilot; data: Data; every: number; lang: string; reload: () => Promise<Data>; onCancel?: () => void; onSaved: () => void }) {
  const t = useT(), gap = useGap(), span = useSpan(), me = useMe();
  const [c, setC] = useState<Config>(pilot?.config ?? { ...fresh(lang, Math.max(24, every)), channel: data.channels[0]?.id ?? "" }), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const set = (p: Partial<Config>) => setC((x) => ({ ...x, ...p }));
  const hours = Array.from({ length: 25 }, (_, h) => h), field = "field mt-2 !bg-cola font-normal";
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setError(""); try { await api("/pilots", { id: pilot?.id, name: c.topic.slice(0, 50), config: c }); track("pilot"); onSaved(); } catch (x) { setError((x as Error).message); setBusy(false); } };
  const link = async () => { setError(""); const before = data.channels.length; const ok = await connect(async () => { const d = await reload(); const fine = d.channels.find((x) => x.network === "youtube" && !x.broken); if (fine && (d.channels.length > before || data.channels.some((x) => x.broken))) { set({ channel: fine.id }); return true; } return false; }); if (!ok) setError(msg("The channel wasn’t connected. Allow both permissions in the Google window.")); };
  return (
    <form onSubmit={submit} className="mt-8 max-w-4xl space-y-7 rounded-frame bg-cola-2 p-5 sm:p-8">
      <label className="block text-lg font-bold">{t("What is the series about?")}<textarea dir="auto" required minLength={3} maxLength={300} rows={2} className={`${field} py-3`} value={c.topic} onChange={(e) => set({ topic: e.target.value })} placeholder={t("Strange stories behind everyday things")} /></label>
      <label className="block font-bold">{t("Anything to keep in mind?")}<input dir="auto" maxLength={300} className={field} value={c.angle} onChange={(e) => set({ angle: e.target.value })} placeholder={t("Curious tone, one story per video, for people who love trivia")} /></label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-gum" checked={c.trends} onChange={(e) => set({ trends: e.target.checked })} />{t("Use what people are talking about that day when it fits")}</label>
      <div className="grid gap-5 sm:grid-cols-3">
        <label className="font-bold">{t("How often")}<select className={field} value={c.every} onChange={(e) => set({ every: Number(e.target.value) })}>{GAPS.map((h) => <option key={h} value={h} disabled={h < every}>{gap(h)}{h < every ? " (Pro)" : ""}</option>)}</select></label>
        <label className="font-bold">{t("How long")}<select className={field} value={c.seconds} onChange={(e) => { const seconds = Number(e.target.value); set({ seconds, ...(seconds > 180 && { aspect: "16:9" as const }) }); }}>{LENGTHS.map((s) => <option key={s} value={s}>{span(s)}</option>)}</select></label>
        <label className="font-bold">{t("Language")}<select className={field} value={c.lang} onChange={(e) => set({ lang: e.target.value })}>{VOICE_LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      </div>
      <fieldset><legend className="font-bold">{t("Only between these hours")}</legend><div className="mt-2 flex max-w-sm items-center gap-3"><select aria-label={t("First hour")} className="field !bg-cola" value={c.from} onChange={(e) => set({ from: Number(e.target.value) })}>{hours.slice(0, 24).map((h) => <option key={h} value={h}>{h}:00</option>)}</select><span>{t("to")}</span><select aria-label={t("Last hour")} className="field !bg-cola" value={c.to} onChange={(e) => set({ to: Number(e.target.value) })}>{hours.slice(1).map((h) => <option key={h} value={h}>{h}:00</option>)}</select></div><p className="mt-2 text-[14px] text-milk/80">{t("Your clock: {zone}", { zone: c.zone.replace(/_/g, " ") })}</p></fieldset>
      <div>
        <Choice title={t("Where")} list={Object.entries(NETWORKS) as [Network, string][]} value={c.network} onPick={(network) => set({ network })} />
        <div className="mt-3 text-[15px]">
          {c.network !== "youtube" ? <p>{t("{network} only lets approved apps post for you, and Loudcut isn’t approved yet. Your videos are made and dated here, and you post them from your phone in two taps.", { network: NETWORKS[c.network] })}</p>
            : !data.youtube ? <p>{t("Posting to YouTube isn’t switched on yet. Your videos are made and dated here, ready to download.")}</p>
            : <div className="flex flex-wrap items-center gap-3">{data.channels.filter((x) => x.network === "youtube").map((x) => <button type="button" key={x.id} aria-pressed={c.channel === x.id} className={`btn btn-small ${c.channel === x.id ? "bg-lemon text-cola" : "bg-cola"}`} onClick={() => set({ channel: x.id })}>{x.title}{x.broken ? ` (${t("connect again")})` : ""}</button>)}<button type="button" className="btn btn-small bg-milk text-cola hover:bg-gum-soft" onClick={() => void link()}>{data.channels.length ? t("Connect another channel") : t("Connect your YouTube channel")}</button></div>}
        </div>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <label className="font-bold">{t("Voice")}<select className={field} value={c.voice} onChange={(e) => set({ voice: e.target.value })}>{VOICES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>
        <Choice title={t("Music")} list={MUSIC} value={c.music} onPick={(music) => set({ music })} />
        <Choice title={t("Captions")} list={STYLE_NAMES} value={c.captions} onPick={(captions) => set({ captions })} />
        <Choice title={t("Shape")} list={(["9:16", "1:1", "16:9"] as Aspect[]).map((a) => [a, a])} value={c.aspect} onPick={(aspect) => set({ aspect })} />
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-gum" checked={c.approve} onChange={(e) => set({ approve: e.target.checked })} /><span><b>{t("Show me each video before it’s scheduled")}</b><span className="block text-[15px] text-milk/85">{t("Leave this on at first. The scripts are written by software and can be wrong, and you answer for what your channel posts.")}</span></span></label>
      {me?.plan && c.every < 12 && <p className="text-[15px] text-milk/85">{t("YouTube can stop paying channels that post many near-identical videos. Give the series room to vary.")}</p>}
      {error && <Notice>{t(error)}</Notice>}
      <div className="flex flex-wrap gap-3"><button className="btn btn-main min-h-14 px-8 text-lg" disabled={busy}>{pilot ? t("Save changes") : t("Start the series")}</button>{onCancel && <button type="button" className="btn bg-cola" onClick={onCancel}>{t("Cancel")}</button>}</div>
    </form>
  );
}

type Made = { blob: Blob; url: string };
function Series({ pilot, data, setData, onEdit, onRemoved }: { pilot: Pilot; data: Data; setData: (f: (d?: Data) => Data | undefined) => void; onEdit: () => void; onRemoved: () => void }) {
  const t = useT(), gap = useGap(), span = useSpan(), day = useDay(), num = useNumber(), me = useMe(), config = useConfig(), rights = PLANS[me!.plan], c = pilot.config;
  const posts = data.posts.filter((p) => p.pilot === pilot.id), written = posts.filter((p) => p.status === "written"), coming = posts.filter((p) => p.at > Date.now() - 3_600_000);
  const [made, setMade] = useState<Record<string, Made>>({}), [work, setWork] = useState<{ label: string; ratio: number }>(), [error, setError] = useState(""), [open, setOpen] = useState(""), [count, setCount] = useState(3), [sure, setSure] = useState(false);
  const stop = useRef(false), channel = data.channels.find((x) => x.id === c.channel && !x.broken), auto = c.network === "youtube" && !!channel;
  const left = Math.max(0, (me!.topics.limit - me!.topics.used) - written.length);
  const kit = rights.brandKits ? me!.user!.profile.kits?.[0] : undefined;
  const change = (id: string, p: Partial<Post>) => setData((d) => d && { ...d, posts: d.posts.map((x) => (x.id === id ? { ...x, ...p } : x)) });

  /** Free footage for a scene, if stock search is switched on. A miss leaves the talking mouth. */
  const footage = async (show: string): Promise<Blob | undefined> => {
    if (!config?.stock || !show) return;
    try { const { videos } = await api<{ videos: { file: string }[] }>(`/ai/stock?q=${encodeURIComponent(show)}`); const v = videos[Math.floor(Math.random() * Math.min(4, videos.length))]; const r = v && await fetch(v.file); return r?.ok ? new Blob([await r.blob()], { type: "video/mp4" }) : undefined; } catch { return undefined; }
  };
  const render = async (p: Post, front: string, from: number, share: number) => {
    const list: MakeScene[] = [];
    for (const [i, s] of p.scenes.entries()) list.push({ say: s.say, picture: i % 4 === 0 ? undefined : await footage(s.show) }); // the mouth opens the video and returns, so the series is recognisable
    const blob = await makeVideo(list, { lang: c.lang, voice: c.voice, title: p.title, captions: c.captions, accent: kit?.accent ?? c.accent, aspect: c.aspect, watermark: rights.watermark, logo: kit?.logo ?? undefined, music: c.music }, (label, r) => setWork({ label: front + t(label), ratio: from + r * share }), () => stop.current);
    if (blob) setMade((m) => ({ ...m, [p.id]: { blob, url: URL.createObjectURL(blob) } }));
    return blob;
  };
  const send = async (p: Post, blob: Blob, front = "", from = 0, share = 1) => {
    await api("/exports", { kind: "topic", key: p.id });
    if (auto) {
      const url = await upload(channel!.id, { blob, title: p.title, post: p.post, at: p.at, lang: c.lang, synthetic: true }, (r) => setWork({ label: front + t("Sending it to YouTube"), ratio: from + r * share }));
      await api(`/pilots/posts/${p.id}`, { status: "scheduled", url }, "PATCH"); change(p.id, { status: "scheduled", url });
    } else {
      save(URL.createObjectURL(blob), fileName(p.title));
      await api(`/pilots/posts/${p.id}`, { status: "saved" }, "PATCH"); change(p.id, { status: "saved" });
    }
    void refreshMe();
  };
  const fill = async () => {
    setError(""); stop.current = false;
    const lock = await (navigator as any).wakeLock?.request("screen").catch(() => null);
    try {
      const todo = written.filter((p) => !made[p.id]).slice(0, count);
      for (let i = 0; i < count && !stop.current; i++) {
        const front = count > 1 ? `${t("Video {n} of {all}", { n: i + 1, all: count })}: ` : "", from = i / count, share = 1 / count;
        let p = todo[i];
        if (!p) { setWork({ label: front + t("Writing"), ratio: from }); p = await api<Post>(`/pilots/${pilot.id}/write`, {}); setData((d) => d && { ...d, posts: [...d.posts, p] }); }
        if (stop.current) break;
        const blob = await render(p, front, from + share * 0.05, share * (c.approve ? 0.95 : 0.7));
        if (blob && !c.approve) await send(p, blob, front, from + share * 0.75, share * 0.25);
      }
    } catch (e) { setError((e as Error).message); }
    void lock?.release(); setWork(undefined);
  };
  const one = async (f: () => Promise<unknown>) => { setError(""); stop.current = false; try { await f(); } catch (e) { setError((e as Error).message); } setWork(undefined); };
  const saveText = (p: Post) => void api(`/pilots/posts/${p.id}`, { title: p.title, post: p.post, scenes: p.scenes }, "PATCH").catch((e) => setError(e.message));
  const last = useMemo(() => coming.filter((p) => p.status !== "written").at(-1)?.at, [coming]);

  return (
    <section className="rounded-frame bg-cola-2 p-5 sm:p-8" aria-label={pilot.name}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><h2 dir="auto" className="text-2xl font-bold">{pilot.name}</h2><p className="mt-1 text-milk/85">{[gap(c.every), span(c.seconds), VOICE_LANGS.find(([v]) => v === c.lang)?.[1], NETWORKS[c.network] + (channel ? ` (${channel.title})` : "")].join(", ")}</p></div>
        <div className="flex gap-2"><button className="btn btn-small bg-cola" onClick={onEdit}>{t("Change")}</button>{sure ? <button className="btn btn-main btn-small" onClick={async () => { await api(`/pilots/${pilot.id}`, undefined, "DELETE").catch(() => {}); onRemoved(); }}>{t("Remove for good")}</button> : <button className="btn btn-small bg-cola" onClick={() => setSure(true)}>{t("Remove")}</button>}</div>
      </div>

      {work ? <div className="mt-6"><Mouth state="chew" teeth={11} tooth="28px" className="h-36 rounded-[28px]"><div className="grid h-full place-items-center"><span className="display text-4xl tabular-nums">{Math.round(work.ratio * 100)}%</span></div></Mouth><div className="mt-3 flex items-center justify-between gap-3"><p role="status">{work.label}</p><button className="btn btn-small bg-cola" onClick={() => { stop.current = true; setWork(undefined); }}>{t("Stop")}</button></div><p className="mt-1 text-[15px] text-milk/80">{t("Keep this tab open while the videos are made.")}</p></div>
        : <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">{t("Make the next")}<select className="field !w-auto !bg-cola" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1, 2, 3, 5, 7, 14].map((n) => <option key={n} value={n}>{num(n)}</option>)}</select></label>
          <button className="btn btn-main" disabled={!left && !written.length} onClick={() => void fill()}>{c.approve || !auto ? t("Make the videos") : t("Make and schedule")}</button>
          <p className="text-[15px] text-milk/85">{left || written.length ? last ? t("Filled until {date}.", { date: day(last, { weekday: "long", day: "numeric", month: "long" }) }) : t("Nothing is scheduled yet.") : t("This month’s topic videos are used up. They come back on the 1st.")}</p>
        </div>}
      {error && <div className="mt-4"><Notice>{t(error)}</Notice></div>}

      {coming.length > 0 && <ol className="mt-6 space-y-3">{coming.map((p) => {
        const m = made[p.id], when = day(p.at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
        return (
          <li key={p.id} className="rounded-2xl bg-cola p-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <time className="w-52 shrink-0 text-[15px] font-semibold text-gum tabular-nums">{when}</time>
              <span dir="auto" className="min-w-40 flex-1 font-semibold">{p.title}</span>
              {p.status === "scheduled" ? <a href={p.url ?? undefined} target="_blank" rel="noopener" className="text-[15px] underline underline-offset-4">{p.at > Date.now() ? t("Scheduled on YouTube") : t("Posted on YouTube")}</a> : p.status === "saved" ? <span className="text-[15px]">{t("Downloaded, yours to post")}</span>
                : m ? <button className="btn btn-main btn-small" disabled={!!work} onClick={() => void one(() => send(p, m.blob))}>{auto ? t("Approve and schedule") : t("Approve and download")}</button> : <button className="btn btn-small bg-cola-2" disabled={!!work} onClick={() => void one(() => render(p, "", 0, 1))}>{t("Make the video")}</button>}
              {p.status === "written" && <button className="min-h-10 text-[15px] underline underline-offset-4" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? "" : p.id)}>{open === p.id ? t("Close") : t("Edit")}</button>}
            </div>
            {m && p.status === "written" && <video src={m.url} controls playsInline className="mt-4 max-h-[52dvh] rounded-2xl bg-cola-2" />}
            {open === p.id && <div className="mt-4 space-y-3">
              <label className="block text-[15px]">{t("Title")}<input dir="auto" maxLength={100} className="field mt-1" value={p.title} onChange={(e) => change(p.id, { title: e.target.value })} onBlur={() => saveText(p)} /></label>
              {p.scenes.map((s, i) => <textarea key={i} dir="auto" rows={2} maxLength={400} aria-label={t("Scene {n}, spoken words", { n: i + 1 })} className="field py-2.5" value={s.say} onChange={(e) => { change(p.id, { scenes: p.scenes.map((x, k) => (k === i ? { ...x, say: e.target.value } : x)) }); setMade(({ [p.id]: _, ...rest }) => rest); }} onBlur={() => saveText(p)} />)}
              <label className="block text-[15px]">{t("Text to post with it")}<textarea dir="auto" rows={2} maxLength={1000} className="field mt-1 py-2.5" value={p.post} onChange={(e) => change(p.id, { post: e.target.value })} onBlur={() => saveText(p)} /></label>
              <button className="min-h-10 text-[15px] underline underline-offset-4" onClick={() => void one(async () => { await api(`/pilots/posts/${p.id}`, undefined, "DELETE"); setData((d) => d && { ...d, posts: d.posts.filter((x) => x.id !== p.id) }); })}>{t("Skip this one")}</button>
            </div>}
          </li>);
      })}</ol>}
    </section>
  );
}
export { ApiError };
