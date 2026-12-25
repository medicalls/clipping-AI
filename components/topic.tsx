"use client";
import { msg } from "@/lib/msg";
import { Link, T, useLang, useT } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, refreshMe, track, useConfig, useMe } from "@/lib/api";
import type { Music } from "@/lib/engine/music";
import type { Aspect, CaptionStyle } from "@/lib/engine/types";
import { VOICE_LANGS, VOICES } from "@/lib/engine/voice";
import { makeVideo, readable } from "@/lib/make";
import { FREE_STYLES, PLANS } from "@/lib/plans";
import { Choice, MUSIC } from "./ad";
import { Dialog } from "./dialog";
import { fileName, Limit, save } from "./export";
import { STYLE_NAMES } from "./landing";
import { Mouth } from "./mouth";
import { Notice } from "./shell";
import { Schedule } from "./schedule";
import { SignIn } from "./signin";

type Stock = { id: number; file: string; poster: string; by: string; page: string };
type Scene = { id: string; say: string; show: string; picture?: { blob: Blob; url: string; by?: string; page?: string } };
type Trend = { title: string; about: string; source: string; url: string };
const LENGTHS = [[20, msg("20 seconds")], [35, msg("35 seconds")], [60, msg("1 minute")], [120, msg("2 minutes")], [180, msg("3 minutes")]] as const;
const scene = (say: string, show = ""): Scene => ({ id: crypto.randomUUID(), say, show });

/** Groups pasted text into scenes of one or two sentences. */
export function toScenes(text: string): Scene[] {
  const out: string[] = [];
  for (const s of text.replace(/\s+/g, " ").match(/[^.!?؟…。]+[.!?؟…。]*["'”’»)]*\s*/g) ?? []) {
    const last = out.at(-1);
    if (last && out.length > 1 && last.length + s.length < 130) out[out.length - 1] = last + s; else out.push(s);
  }
  return out.map((s) => scene(s.trim())).filter((s) => /[\p{L}\p{N}]/u.test(s.say)).slice(0, 34);
}

export function Topic() {
  const t = useT();
  const me = useMe(), config = useConfig(), rights = PLANS[me?.plan ?? "free"];
  const [topic, setTopic] = useState(""), [seconds, setSeconds] = useState(35), [trends, setTrends] = useState<{ trends: Trend[]; more: number }>(), [own, setOwn] = useState(false);
  const [scenes, setScenes] = useState<Scene[]>(), [title, setTitle] = useState(""), [post, setPost] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [signin, setSignin] = useState(false);
  const [voice, setVoice] = useState("F1"), [lang, setLang] = useState<string>(useLang()), [music, setMusic] = useState<Music>("bounce"), [captions, setCaptions] = useState<CaptionStyle>("loud"), [aspect, setAspect] = useState<Aspect>("9:16");
  const [work, setWork] = useState<{ label: string; ratio: number }>(), [result, setResult] = useState<{ blob: Blob; url: string; key: string }>();
  const stop = useRef(false);

  useEffect(() => { api("/trends").then(setTrends).catch(() => {}); const q = new URLSearchParams(location.search).get("topic"); if (q) setTopic(q.slice(0, 300)); }, []);
  useEffect(() => { if (signin && me?.user) { setSignin(false); void write(); } }, [me?.user?.id]); // eslint-disable-line

  const write = async () => {
    setError("");
    if (own) { const s = toScenes(topic); if (!s.length) return setError(msg("Write or paste what the voice should say.")); setTitle(topic.split(/\s+/).slice(0, 7).join(" ")); setScenes(s); return; }
    if (!me?.user) return setSignin(true);
    setBusy(true);
    try {
      const r = await api<{ title: string; post: string; scenes: { say: string; show: string }[] }>("/ai/script", { topic, seconds, lang });
      setTitle(r.title); setPost(r.post); setScenes(r.scenes.map((s) => scene(s.say, s.show))); track("topic");
    } catch (e) { setError((e as Error).message); if ((e as ApiError).code === "ai-off") setOwn(true); }
    setBusy(false);
  };
  const change = (id: string, p: Partial<Scene>) => { setScenes((s) => s?.map((x) => (x.id === id ? { ...x, ...p } : x))); setResult(undefined); };

  const make = async () => {
    const list = scenes!.filter((s) => s.say.trim());
    if (!list.length) return setError(msg("Write what the voice should say first."));
    setError(""); setResult(undefined); stop.current = false;
    try {
      const kit = me?.user?.profile.kits?.[0];
      const blob = await makeVideo(list.map((s) => ({ say: s.say, picture: s.picture?.blob })), { lang, voice, title, captions, accent: kit && rights.brandKits ? kit.accent : "#FFE14A", aspect, music, watermark: rights.watermark, logo: (rights.brandKits && kit?.logo) || undefined },
        (label, ratio) => setWork({ label, ratio }), () => stop.current);
      if (blob) setResult({ blob, url: URL.createObjectURL(blob), key: crypto.randomUUID() });
    } catch (e) { setError((e as Error).message); }
    setWork(undefined);
  };

  if (!scenes) return (
    <div className="mx-auto max-w-5xl px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
      <Mouth state={busy ? "chew" : "rest"} className="rounded-[clamp(32px,6vw,72px)] !bg-cola-2 [--tooth:clamp(34px,6vw,64px)]">
        <form onSubmit={(e) => { e.preventDefault(); void write(); }} className="relative z-[1] mx-auto grid max-w-2xl gap-5 px-6 py-24 sm:py-28">
          <h1 className="display text-center text-4xl sm:text-6xl">{t("What should I talk about?")}</h1>
          <textarea dir="auto" aria-label={own ? t("Your script") : t("Topic")} required rows={own ? 7 : 3} maxLength={own ? 5000 : 300} className="field !bg-cola py-3 text-lg" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={own ? t("Write what the voice should say, word for word.") : t("Why soap was once worth more than gold")} />
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {!own && LENGTHS.map(([n, l]) => <button type="button" key={n} aria-pressed={seconds === n} onClick={() => setSeconds(n)} className={`btn btn-small ${seconds === n ? "bg-gum text-cola" : "bg-cola hover:bg-[#5d2333]"}`}>{t(l)}</button>)}
          </div>
          <label className="justify-self-center text-[15px] text-milk/85">{t("Language")}{" "}<select value={lang} onChange={(e) => setLang(e.target.value)} className="ms-1 min-h-10 rounded-lg bg-cola px-2 text-milk">{VOICE_LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <div className="grid justify-items-center gap-2"><button className="btn btn-main min-h-14 px-8 text-lg" disabled={busy}>{busy ? t("Writing") : own ? t("Make scenes") : t("Write the script")}</button><button type="button" className="min-h-11 text-[15px] underline underline-offset-4" onClick={() => { setOwn(!own); setError(""); }}>{own ? t("Let Loudcut write it") : t("I have my own script")}</button></div>
        </form>
      </Mouth>
      {!!trends?.trends.length && !own && (
        <section className="mt-12"><h2 className="text-xl font-bold">{t("What people are talking about")}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{trends.trends.slice(0, 12).map((x) => <li key={x.source + x.title}><button onClick={() => { setTopic(x.title); scrollTo({ top: 0 }); }} className="h-full w-full rounded-2xl bg-cola-2 p-4 text-start hover:bg-[#5d2333]"><b className="line-clamp-2 leading-snug" dir="auto">{x.title}</b><span className="mt-1 block text-[14px] text-milk/80">{t(x.about)}</span></button></li>)}</ul>
          {trends.more > 0 && <p className="mt-4 text-[15px] text-milk/85"><T k="{more} more with <a>Creator</a>, which also matches them to moments in your own videos." vars={{ more: trends.more }} a={(x: React.ReactNode) => <Link href="/pricing" className="underline underline-offset-4">{x}</Link>} /></p>}
          <p className="mt-4 text-[14px] text-milk/75">{t("From Wikipedia, Bluesky and Hacker News. Check the facts before you post about news.")}</p>
        </section>
      )}
      {signin && <Dialog title={t("Sign in to write a script")} onClose={() => setSignin(false)}><p className="mb-5">{t("It’s free. One topic video a month, no card.")}</p><SignIn popup onDone={() => {}} /></Dialog>}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-4 pb-24 sm:px-6 lg:grid-cols-[1fr_360px]">
      <section aria-label={t("Script")} className="min-w-0">
        <div className="flex items-center gap-3"><input dir="auto" aria-label={t("Title")} className="min-w-0 flex-1 bg-transparent py-2 text-2xl font-bold focus:outline-none" value={title} onChange={(e) => setTitle(e.target.value)} /><button className="btn btn-dark btn-small" onClick={() => { setScenes(undefined); setResult(undefined); }}>{t("Start over")}</button></div>
        <p className="mb-5 text-[15px] text-milk/85">{t("Read it once before you post. The script is written by software and can be wrong.")}</p>
        <ol className="space-y-4">{scenes.map((s, i) => <SceneRow key={s.id} n={i + 1} s={s} stock={!!config?.stock && !!me?.user} onChange={(p) => change(s.id, p)} onRemove={scenes.length > 1 ? () => { setScenes(scenes.filter((x) => x.id !== s.id)); setResult(undefined); } : undefined} />)}</ol>
        {scenes.length < 34 && <button className="btn btn-dark btn-small mt-4" onClick={() => setScenes([...scenes, scene("")])}>{t("Add a scene")}</button>}
      </section>
      <section aria-label={t("Video")} className="space-y-6 lg:sticky lg:top-4 lg:self-start">
        {result ? <Finished result={result} title={title} post={post} lang={lang} />
          : work ? <div><Mouth state="chew" teeth={7} tooth="34px" className="h-48 rounded-[32px] !bg-cola-2"><div className="grid h-full place-items-center"><span className="display text-5xl tabular-nums">{Math.round(work.ratio * 100)}%</span></div></Mouth><div className="mt-3 flex items-center justify-between gap-3"><p role="status">{t(work.label)}</p><button className="btn btn-dark btn-small" onClick={() => { stop.current = true; setWork(undefined); }}>{t("Stop")}</button></div></div> : null}
        {error && <Notice>{error}</Notice>}
        {!work && <button className={`btn w-full ${result ? "btn-dark" : "btn-main min-h-14 text-lg"}`} onClick={() => void make()}>{result ? t("Make it again") : t("Make the video")}</button>}
        <label className="block font-bold">{t("Voice")}<select className="field mt-2 font-normal" value={voice} onChange={(e) => { setVoice(e.target.value); setResult(undefined); }}>{VOICES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>
        <label className="block font-bold">{t("Language")}<select className="field mt-2 font-normal" value={lang} onChange={(e) => { setLang(e.target.value); setResult(undefined); }}>{VOICE_LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <Choice title={t("Music")} list={MUSIC} value={music} onPick={(v) => { setMusic(v); setResult(undefined); }} />
        <Choice title={t("Captions")} list={STYLE_NAMES.filter(([id]) => rights.allStyles || FREE_STYLES.includes(id))} value={captions} onPick={(v) => { setCaptions(v); setResult(undefined); }} />
        <Choice title={t("Shape")} list={(["9:16", "4:5", "1:1", "16:9"] as Aspect[]).map((a) => [a, a])} value={aspect} onPick={(v) => { setAspect(v); setResult(undefined); }} />
        <p className="text-[14px] text-milk/80">{t("The voice is synthetic. TikTok, Instagram and YouTube ask you to label that when you post.")}</p>
      </section>
    </div>
  );
}

function SceneRow({ n, s, stock, onChange, onRemove }: { n: number; s: Scene; stock: boolean; onChange: (p: Partial<Scene>) => void; onRemove?: () => void }) {
  const t = useT();
  const [found, setFound] = useState<Stock[]>(), [q, setQ] = useState(s.show), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const search = async () => { setBusy(true); setNote(""); try { const { videos } = await api<{ videos: Stock[] }>(`/ai/stock?q=${encodeURIComponent(q)}`); setFound(videos); if (!videos.length) setNote(msg("Nothing found. Try a simpler word.")); } catch (e) { setNote((e as Error).message); } setBusy(false); };
  const pick = async (v: Stock) => { setBusy(true); try { const r = await fetch(v.file); if (!r.ok) throw 0; const b = await r.blob(); onChange({ picture: { blob: new Blob([b], { type: "video/mp4" }), url: v.poster, by: v.by, page: v.page } }); setFound(undefined); } catch { setNote(msg("That clip didn’t load. Try another.")); } setBusy(false); };
  const own = async (f: File) => {
    setNote("");
    try { await readable(f); onChange({ picture: { blob: f, url: URL.createObjectURL(f) } }); } catch (e) { setNote((e as Error).message); }
  };
  const still = useMemo(() => s.picture && (s.picture.by || s.picture.blob.type.startsWith("image/")), [s.picture]);
  return (
    <li className="rounded-2xl bg-cola-2 p-4">
      <div className="flex gap-4">
        <label className="grid h-32 w-18 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl bg-gum text-center text-xs leading-tight font-semibold text-cola focus-within:outline-3 focus-within:outline-gum">
          {s.picture ? still ? <img src={s.picture.url} alt="" className="size-full object-cover" /> : <video src={s.picture.url} muted playsInline preload="metadata" className="size-full object-cover" /> : <span className="px-1">{t("Talking mouth")}</span>}
          <input type="file" accept="image/*,video/*" className="sr-only" aria-label={t("Your own picture or video for scene {n}", { n })} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void own(f); }} />
        </label>
        <div className="min-w-0 flex-1">
          <textarea dir="auto" aria-label={t("Scene {n}, spoken words", { n })} rows={3} maxLength={400} className="w-full resize-y rounded-lg bg-cola p-3 leading-snug focus:outline-2 focus:outline-gum" value={s.say} onChange={(e) => onChange({ say: e.target.value })} />
          <div className="mt-1 flex flex-wrap items-center gap-x-4 text-[14px]">
            {s.picture ? <><button className="min-h-9 underline underline-offset-4" onClick={() => onChange({ picture: undefined })}>{t("Use the mouth")}</button>{s.picture.by && <a href={s.picture.page} target="_blank" rel="noopener" className="text-milk/80 underline underline-offset-4">{t("Video by {by} on Pexels", { by: s.picture.by })}</a>}</> : <span className="text-milk/80">{t("Click the picture to use your own")}</span>}
            {onRemove && <button className="ms-auto min-h-9 underline underline-offset-4" onClick={onRemove}>{t("Remove")}</button>}
          </div>
        </div>
      </div>
      {stock && <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}><input aria-label={t("Search footage for scene {n}", { n })} className="field !min-h-10 !bg-cola text-[15px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search free footage")} /><button className="btn btn-small bg-cola hover:bg-[#5d2333]" disabled={busy || !q.trim()}>{busy ? t("Loading") : t("Search")}</button></form>}
      {note && <p className="mt-2 text-[14px]" role="status">{t(note)}</p>}
      {!!found?.length && <div className="thin-scroll mt-3 flex gap-2 overflow-x-auto pb-1">{found.map((v) => <button key={v.id} onClick={() => void pick(v)} disabled={busy} aria-label={t("Use the video by {by}", { by: v.by })} className="shrink-0"><img src={v.poster} alt="" className="h-28 w-16 rounded-lg object-cover" /></button>)}</div>}
    </li>
  );
}

function Finished({ result, title, post, lang }: { result: { blob: Blob; url: string; key: string }; title: string; post: string; lang: string }) {
  const t = useT();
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
      <button className="btn btn-main w-full" onClick={() => void download()}>{saved ? t("Download again") : t("Download")}</button>
      {error && ((error as ApiError).code === "limit" ? <div className="rounded-2xl bg-milk p-5 text-cola"><Limit message={error.message} free={false} />{me?.plan === "free" && <Link href="/pricing" target="_blank" className="btn btn-main mt-4 w-full">{t("See plans")}</Link>}</div> : <Notice>{error.message}</Notice>)}
      {saved && <label className="block font-bold">{t("Text to post with it")}<textarea dir="auto" rows={3} className="field mt-2 py-3 font-normal" value={text} onChange={(e) => setText(e.target.value)} /></label>}
      {saved && <Schedule spoken={lang} items={[{ file: new File([result.blob], fileName(title), { type: "video/mp4" }), title, post: text, synthetic: true }]} />}
      {signin && <Dialog title={t("Sign in to download")} onClose={() => setSignin(false)}><p className="mb-5">{t("It’s free. Your video stays open here.")}</p><SignIn popup onDone={() => {}} /></Dialog>}
    </div>
  );
}
