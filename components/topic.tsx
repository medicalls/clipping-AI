"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, refreshMe, track, useConfig, useMe } from "@/lib/api";
import { probe, renderTopic, speak } from "@/lib/engine";
import type { Aspect, CaptionStyle } from "@/lib/engine/types";
import type { Spoken } from "@/lib/engine/voice.worker";
import { FREE_STYLES, PLANS } from "@/lib/plans";
import { Dialog } from "./dialog";
import { fileName, Limit, save } from "./export";
import { STYLE_NAMES } from "./landing";
import { Mouth } from "./mouth";
import { Notice } from "./shell";
import { SignIn } from "./signin";

type Stock = { id: number; file: string; poster: string; by: string; page: string };
type Scene = { id: string; say: string; show: string; picture?: { blob: Blob; url: string; by?: string; page?: string } };
type Trend = { title: string; about: string; source: string; url: string };
const VOICES = [["af_heart", "Heart, warm"], ["af_bella", "Bella, bright"], ["am_michael", "Michael, calm"], ["am_puck", "Puck, lively"]];
const LENGTHS = [[20, "20 seconds"], [35, "35 seconds"], [50, "50 seconds"]] as const;
const scene = (say: string, show = ""): Scene => ({ id: crypto.randomUUID(), say, show });

/** Groups pasted text into scenes of one or two sentences. */
export function toScenes(text: string): Scene[] {
  const out: string[] = [];
  for (const s of text.replace(/\s+/g, " ").match(/[^.!?…]+[.!?…]*["'”’)]*\s*/g) ?? []) {
    const last = out.at(-1);
    if (last && out.length > 1 && last.length + s.length < 130) out[out.length - 1] = last + s; else out.push(s);
  }
  return out.map((s) => scene(s.trim())).filter((s) => /[\p{L}\p{N}]/u.test(s.say)).slice(0, 14);
}

export function Topic() {
  const me = useMe(), config = useConfig(), rights = PLANS[me?.plan ?? "free"];
  const [topic, setTopic] = useState(""), [seconds, setSeconds] = useState(35), [trends, setTrends] = useState<{ trends: Trend[]; more: number }>(), [own, setOwn] = useState(false);
  const [scenes, setScenes] = useState<Scene[]>(), [title, setTitle] = useState(""), [post, setPost] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [signin, setSignin] = useState(false);
  const [voice, setVoice] = useState("af_heart"), [captions, setCaptions] = useState<CaptionStyle>("loud"), [aspect, setAspect] = useState<Aspect>("9:16");
  const [work, setWork] = useState<{ label: string; ratio: number }>(), [result, setResult] = useState<{ blob: Blob; url: string; key: string }>();
  const spoken = useRef(new Map<string, Promise<Spoken>>()), stop = useRef(false);

  useEffect(() => { api("/trends").then(setTrends).catch(() => {}); const q = new URLSearchParams(location.search).get("topic"); if (q) setTopic(q.slice(0, 300)); }, []);
  useEffect(() => { if (signin && me?.user) { setSignin(false); void write(); } }, [me?.user?.id]); // eslint-disable-line

  const write = async () => {
    setError("");
    if (own) { const s = toScenes(topic); if (!s.length) return setError("Write or paste what the voice should say."); setTitle(topic.split(/\s+/).slice(0, 7).join(" ")); setScenes(s); return; }
    if (!me?.user) return setSignin(true);
    setBusy(true);
    try {
      const r = await api<{ title: string; post: string; scenes: { say: string; show: string }[] }>("/ai/script", { topic, seconds });
      setTitle(r.title); setPost(r.post); setScenes(r.scenes.map((s) => scene(s.say, s.show))); track("topic");
    } catch (e) { setError((e as Error).message); if ((e as ApiError).code === "ai-off") setOwn(true); }
    setBusy(false);
  };
  const change = (id: string, p: Partial<Scene>) => { setScenes((s) => s?.map((x) => (x.id === id ? { ...x, ...p } : x))); setResult(undefined); };

  const make = async () => {
    const list = scenes!.filter((s) => s.say.trim());
    if (!list.length) return setError("Write what the voice should say first.");
    setError(""); setResult(undefined); stop.current = false;
    try {
      const said: Spoken[] = [];
      for (let i = 0; i < list.length; i++) {
        const key = `${voice}|${list[i].say}`, label = i ? `Reading scene ${i + 1} of ${list.length}` : "Warming up the voice";
        setWork({ label, ratio: (i / list.length) * 0.7 });
        if (!spoken.current.has(key)) spoken.current.set(key, speak({ line: list[i].say, voice }, (r) => setWork({ label: "Downloading the voice, once", ratio: r * 0.1 })).catch((e) => { spoken.current.delete(key); throw e; }));
        said.push(await spoken.current.get(key)!);
        if (stop.current) return setWork(undefined);
      }
      if (said.reduce((n, s) => n + s.seconds, 0) > 180) throw new Error("This runs over 3 minutes. Shorten it to under 3, which is the limit on YouTube Shorts.");
      const kit = me?.user?.profile.kits?.[0];
      const { blob } = await renderTopic({ scenes: said.map((s, i) => ({ ...s, picture: list[i].picture?.blob })), title, captions, accent: kit && rights.brandKits ? kit.accent : "#FFE14A", aspect, watermark: rights.watermark, logo: (rights.brandKits && kit?.logo) || undefined },
        (r) => setWork({ label: "Drawing the video", ratio: 0.7 + r * 0.3 }));
      if (!stop.current) setResult({ blob, url: URL.createObjectURL(blob), key: crypto.randomUUID() });
    } catch (e) { setError((e as Error).message); }
    setWork(undefined);
  };
  const pressed = (on: boolean) => `btn btn-small ${on ? "bg-gum text-cola" : "btn-dark"}`;

  if (!scenes) return (
    <div className="mx-auto max-w-5xl px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
      <Mouth state={busy ? "chew" : "rest"} className="rounded-[clamp(32px,6vw,72px)] !bg-cola-2 [--tooth:clamp(34px,6vw,64px)]">
        <form onSubmit={(e) => { e.preventDefault(); void write(); }} className="relative z-[1] mx-auto grid max-w-2xl gap-5 px-6 py-24 sm:py-28">
          <h1 className="display text-center text-4xl sm:text-6xl">What should I talk about?</h1>
          <textarea aria-label={own ? "Your script" : "Topic"} required rows={own ? 7 : 3} maxLength={own ? 2500 : 300} className="field !bg-cola py-3 text-lg" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={own ? "Write in English what the voice should say, word for word." : "Why soap was once worth more than gold"} />
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {!own && LENGTHS.map(([n, l]) => <button type="button" key={n} aria-pressed={seconds === n} onClick={() => setSeconds(n)} className={`btn btn-small ${seconds === n ? "bg-gum text-cola" : "bg-cola hover:bg-[#5d2333]"}`}>{l}</button>)}
          </div>
          <div className="grid justify-items-center gap-2"><button className="btn btn-main min-h-14 px-8 text-lg" disabled={busy}>{busy ? "Writing" : own ? "Make scenes" : "Write the script"}</button><button type="button" className="min-h-11 text-[15px] underline underline-offset-4" onClick={() => { setOwn(!own); setError(""); }}>{own ? "Let Loudcut write it" : "I have my own script"}</button></div>
        </form>
      </Mouth>
      {!!trends?.trends.length && !own && (
        <section className="mt-12"><h2 className="text-xl font-bold">What people are talking about</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{trends.trends.slice(0, 12).map((t) => <li key={t.source + t.title}><button onClick={() => { setTopic(t.title); scrollTo({ top: 0 }); }} className="h-full w-full rounded-2xl bg-cola-2 p-4 text-left hover:bg-[#5d2333]"><b className="line-clamp-2 leading-snug">{t.title}</b><span className="mt-1 block text-[14px] text-milk/80">{t.about}</span></button></li>)}</ul>
          {trends.more > 0 && <p className="mt-4 text-[15px] text-milk/85">{trends.more} more with <Link href="/pricing" className="underline underline-offset-4">Creator</Link>, which also matches them to moments in your own videos.</p>}
          <p className="mt-4 text-[14px] text-milk/75">From Wikipedia, Bluesky and Hacker News. Check the facts before you post about news.</p>
        </section>
      )}
      {signin && <Dialog title="Sign in to write a script" onClose={() => setSignin(false)}><p className="mb-5">It’s free. One topic video a month, no card.</p><SignIn popup onDone={() => {}} /></Dialog>}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-4 pb-24 sm:px-6 lg:grid-cols-[1fr_360px]">
      <section aria-label="Script" className="min-w-0">
        <div className="flex items-center gap-3"><input aria-label="Title" className="min-w-0 flex-1 bg-transparent py-2 text-2xl font-bold focus:outline-none" value={title} onChange={(e) => setTitle(e.target.value)} /><button className="btn btn-dark btn-small" onClick={() => { setScenes(undefined); setResult(undefined); }}>Start over</button></div>
        <p className="mb-5 text-[15px] text-milk/85">Read it once before you post. The script is written by software and can be wrong.</p>
        <ol className="space-y-4">{scenes.map((s, i) => <SceneRow key={s.id} n={i + 1} s={s} stock={!!config?.stock && !!me?.user} onChange={(p) => change(s.id, p)} onRemove={scenes.length > 1 ? () => { setScenes(scenes.filter((x) => x.id !== s.id)); setResult(undefined); } : undefined} />)}</ol>
        {scenes.length < 14 && <button className="btn btn-dark btn-small mt-4" onClick={() => setScenes([...scenes, scene("")])}>Add a scene</button>}
      </section>
      <section aria-label="Video" className="space-y-6 lg:sticky lg:top-4 lg:self-start">
        {result ? <Finished result={result} title={title} post={post} />
          : work ? <div><Mouth state="chew" teeth={7} tooth="34px" className="h-48 rounded-[32px] !bg-cola-2"><div className="grid h-full place-items-center"><span className="display text-5xl tabular-nums">{Math.round(work.ratio * 100)}%</span></div></Mouth><div className="mt-3 flex items-center justify-between gap-3"><p role="status">{work.label}</p><button className="btn btn-dark btn-small" onClick={() => { stop.current = true; setWork(undefined); }}>Stop</button></div></div> : null}
        {error && <Notice>{error}</Notice>}
        {!work && <button className={`btn w-full ${result ? "btn-dark" : "btn-main min-h-14 text-lg"}`} onClick={() => void make()}>{result ? "Make it again" : "Make the video"}</button>}
        <label className="block font-bold">Voice<select className="field mt-2 font-normal" value={voice} onChange={(e) => { setVoice(e.target.value); setResult(undefined); }}>{VOICES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <div><h2 className="mb-2 font-bold">Captions</h2><div className="flex flex-wrap gap-2">{STYLE_NAMES.filter(([id]) => rights.allStyles || FREE_STYLES.includes(id)).map(([id, n]) => <button key={id} aria-pressed={captions === id} className={pressed(captions === id)} onClick={() => { setCaptions(id); setResult(undefined); }}>{n}</button>)}</div></div>
        <div><h2 className="mb-2 font-bold">Shape</h2><div className="flex flex-wrap gap-2">{(["9:16", "4:5", "1:1", "16:9"] as Aspect[]).map((a) => <button key={a} aria-pressed={aspect === a} className={pressed(aspect === a)} onClick={() => { setAspect(a); setResult(undefined); }}>{a}</button>)}</div></div>
        <p className="text-[14px] text-milk/80">The voice is synthetic. TikTok, Instagram and YouTube ask you to label that when you post.</p>
      </section>
    </div>
  );
}

function SceneRow({ n, s, stock, onChange, onRemove }: { n: number; s: Scene; stock: boolean; onChange: (p: Partial<Scene>) => void; onRemove?: () => void }) {
  const [found, setFound] = useState<Stock[]>(), [q, setQ] = useState(s.show), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const search = async () => { setBusy(true); setNote(""); try { const { videos } = await api<{ videos: Stock[] }>(`/ai/stock?q=${encodeURIComponent(q)}`); setFound(videos); if (!videos.length) setNote("Nothing found. Try a simpler word."); } catch (e) { setNote((e as Error).message); } setBusy(false); };
  const pick = async (v: Stock) => { setBusy(true); try { const r = await fetch(v.file); if (!r.ok) throw 0; const b = await r.blob(); onChange({ picture: { blob: new Blob([b], { type: "video/mp4" }), url: v.poster, by: v.by, page: v.page } }); setFound(undefined); } catch { setNote("That clip didn’t load. Try another."); } setBusy(false); };
  const own = async (f: File) => {
    setNote("");
    try { // checked now, so a file the browser can't read doesn't stop the video at the end
      if (f.type.startsWith("image/")) (await createImageBitmap(f)).close(); else await probe(f);
      onChange({ picture: { blob: f, url: URL.createObjectURL(f) } });
    } catch { setNote("This browser can’t read that file. Use a JPG, PNG or MP4."); }
  };
  const still = useMemo(() => s.picture && (s.picture.by || s.picture.blob.type.startsWith("image/")), [s.picture]);
  return (
    <li className="rounded-2xl bg-cola-2 p-4">
      <div className="flex gap-4">
        <label className="grid h-32 w-18 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl bg-gum text-center text-xs leading-tight font-semibold text-cola focus-within:outline-3 focus-within:outline-gum">
          {s.picture ? still ? <img src={s.picture.url} alt="" className="size-full object-cover" /> : <video src={s.picture.url} muted playsInline preload="metadata" className="size-full object-cover" /> : <span className="px-1">Talking mouth</span>}
          <input type="file" accept="image/*,video/*" className="sr-only" aria-label={`Your own picture or video for scene ${n}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void own(f); }} />
        </label>
        <div className="min-w-0 flex-1">
          <textarea aria-label={`Scene ${n}, spoken words`} rows={3} maxLength={400} className="w-full resize-y rounded-lg bg-cola p-3 leading-snug focus:outline-2 focus:outline-gum" value={s.say} onChange={(e) => onChange({ say: e.target.value })} />
          <div className="mt-1 flex flex-wrap items-center gap-x-4 text-[14px]">
            {s.picture ? <><button className="min-h-9 underline underline-offset-4" onClick={() => onChange({ picture: undefined })}>Use the mouth</button>{s.picture.by && <a href={s.picture.page} target="_blank" rel="noopener" className="text-milk/80 underline underline-offset-4">Video by {s.picture.by} on Pexels</a>}</> : <span className="text-milk/80">Click the picture to use your own</span>}
            {onRemove && <button className="ml-auto min-h-9 underline underline-offset-4" onClick={onRemove}>Remove</button>}
          </div>
        </div>
      </div>
      {stock && <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}><input aria-label={`Search footage for scene ${n}`} className="field !min-h-10 !bg-cola text-[15px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search free footage" /><button className="btn btn-small bg-cola hover:bg-[#5d2333]" disabled={busy || !q.trim()}>{busy ? "Loading" : "Search"}</button></form>}
      {note && <p className="mt-2 text-[14px]" role="status">{note}</p>}
      {!!found?.length && <div className="thin-scroll mt-3 flex gap-2 overflow-x-auto pb-1">{found.map((v) => <button key={v.id} onClick={() => void pick(v)} disabled={busy} aria-label={`Use the video by ${v.by}`} className="shrink-0"><img src={v.poster} alt="" className="h-28 w-16 rounded-lg object-cover" /></button>)}</div>}
    </li>
  );
}

function Finished({ result, title, post }: { result: { blob: Blob; url: string; key: string }; title: string; post: string }) {
  const me = useMe();
  const [error, setError] = useState<ApiError | Error>(), [signin, setSignin] = useState(false), [text, setText] = useState(post || title), [saved, setSaved] = useState(false);
  const download = async () => {
    setError(undefined);
    try { await api("/exports", { kind: "topic", key: result.key }); save(result.url, fileName(title)); setSaved(true); void refreshMe(); }
    catch (e) { if ((e as ApiError).status === 401) setSignin(true); else setError(e as Error); }
  };
  useEffect(() => { if (signin && me?.user) { setSignin(false); void download(); } }, [me?.user?.id]); // eslint-disable-line
  return (
    <div className="space-y-4">
      <video src={result.url} controls playsInline className="mx-auto max-h-[56dvh] w-full rounded-2xl bg-cola-2" />
      <button className="btn btn-main w-full" onClick={() => void download()}>{saved ? "Download again" : "Download"}</button>
      {error && ((error as ApiError).code === "limit" ? <div className="rounded-2xl bg-milk p-5 text-cola"><Limit message={error.message} free={false} />{me?.plan === "free" && <Link href="/pricing" target="_blank" className="btn btn-main mt-4 w-full">See plans</Link>}</div> : <Notice>{error.message}</Notice>)}
      {saved && <label className="block font-bold">Text to post with it<textarea rows={3} className="field mt-2 py-3 font-normal" value={text} onChange={(e) => setText(e.target.value)} /></label>}
      {signin && <Dialog title="Sign in to download" onClose={() => setSignin(false)}><p className="mb-5">It’s free. Your video stays open here.</p><SignIn popup onDone={() => {}} /></Dialog>}
    </div>
  );
}
