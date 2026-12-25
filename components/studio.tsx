"use client";
import { msg } from "@/lib/msg";
import { Link, T, useLang, usePlace, useT } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, refreshMe, track, useMe, type Kit } from "@/lib/api";
import { probe, scanFaces, transcribe, type Progress } from "@/lib/engine";
import { loadDemo } from "@/lib/engine/demo";
import { findMoments, toClip, type Candidate } from "@/lib/engine/moments";
import { lengthOf, spansOf } from "@/lib/engine/timeline";
import { plan as makePlan, type Plan } from "@/lib/engine/reframe";
import type { Clip, FaceSample } from "@/lib/engine/types";
import { takeFile } from "@/lib/handoff";
import { fingerprint, listProjects, removeProject, reopen, saveProject, type Project } from "@/lib/projects";
import { PLANS } from "@/lib/plans";
import { Editor } from "./editor";
import { ExportDialog } from "./export";
import { Mouth } from "./mouth";
import { Player, type PlayerHandle } from "./player";
import { Notice } from "./shell";

const LANGUAGES: [string, string][] = [["", msg("Detect the language")], ["en", "English"], ["fr", msg("French")], ["ar", msg("Arabic")], ["es", msg("Spanish")], ["de", msg("German")], ["pt", msg("Portuguese")], ["it", msg("Italian")], ["tr", msg("Turkish")], ["nl", msg("Dutch")], ["hi", msg("Hindi")]];
type Work = { name: string; progress: Progress | null; ranking?: boolean };

/** Asks the language model to re-rank what the local search found. Any failure keeps the local order. */
async function rank(found: Candidate[], steer: string, ui: string): Promise<Clip[]> {
  const clips = found.map(toClip);
  try {
    const { clips: picks } = await api<{ clips: { i: number; score: number; title: string; why: string; post: string; trend?: string }[] | null }>("/ai/pick", { clips: found.map((f) => ({ text: f.text })), steer, ui });
    for (const p of picks ?? []) {
      const c = clips[p.i];
      if (!c) continue;
      c.score = Math.round(c.score * 0.4 + p.score * 0.6);
      if (p.title) { c.title = p.title; c.headline = p.title; }
      if (p.why) c.reasons = [p.why, ...c.reasons].slice(0, 3);
      if (p.post) c.post = p.post;
      if (p.trend) c.trend = p.trend;
    }
  } catch { /* the local ranking stands */ }
  return clips.sort((a, b) => b.score - a.score);
}

export function Studio() {
  const t = useT();
  const ui = useLang(), at = usePlace(), me = useMe(), rights = PLANS[me?.plan ?? "free"];
  const [project, setProject] = useState<Project>(), [file, setFile] = useState<File>(), [work, setWork] = useState<Work>(), [error, setError] = useState("");
  const [active, setActive] = useState(""), [plans, setPlans] = useState<Record<string, FaceSample[]>>({}), [framing, setFraming] = useState(false);
  const [exporting, setExporting] = useState<Clip[]>(), [language, setLanguage] = useState(""), [steer, setSteer] = useState(""), [searching, setSearching] = useState(false);
  const [demoPlan, setDemoPlan] = useState<Plan>(), [kitId, setKitId] = useState<string>();
  const stop = useRef<AbortController>(undefined), player = useRef<PlayerHandle>(null);
  const kits: Kit[] = rights.brandKits ? me?.user?.profile.kits ?? [] : [];
  const kit = kits.find((k) => k.id === kitId);

  const trends = useCallback(async () => (rights.trends ? (await api("/trends").catch(() => ({ trends: [] }))).trends.map((t: { title: string }) => t.title) : []), [rights.trends]);

  const start = useCallback(async (f: File, handle?: FileSystemFileHandle, job: "clips" | "remake" = "clips") => {
    setError(""); setPlans({}); setDemoPlan(undefined);
    const known = (await listProjects().catch(() => [])).find((p) => p.id === fingerprint(f));
    if (known && job === "clips") { setFile(f); setProject({ ...known, handle: handle ?? known.handle }); setActive(known.clips[0]?.id ?? ""); return; }
    stop.current = new AbortController();
    setWork({ name: f.name, progress: null });
    track("video");
    // Keeps the screen on while the browser works; phones pause pages when it goes dark.
    const lock = await (navigator as any).wakeLock?.request("screen").catch(() => null);
    try {
      const info = await probe(f);
      const transcript = await transcribe(f, info.duration, language || null, (progress) => setWork((w) => w && { ...w, progress }), stop.current.signal);
      if (transcript.words.length < 12) throw new Error(msg("There's almost no speech in this video, so there are no moments to pick. Try one where someone talks."));
      setWork((w) => w && { ...w, ranking: true });
      if (job === "remake") {
        if (info.duration > 180) throw new Error(msg("A remake works on videos up to 3 minutes. For a longer one, find clips in it first."));
        const text = transcript.words.map((w) => w.t).join(" "), one = toClip({ start: 0, end: info.duration, text, score: 99, reasons: [msg("The whole video, with the same words")], title: f.name.replace(/\.[^.]+$/, "") }, 0);
        const p: Project = { id: `${fingerprint(f)}:remake`, name: one.title, size: f.size, saved: Date.now(), info, transcript, clips: [{ ...one, start: 0, end: info.duration, headline: "", punch: true }], handle };
        setFile(f); setProject(p); setActive(p.clips[0].id); await saveProject(p).catch(() => {});
        return;
      }
      const found = findMoments(transcript, { trends: await trends() });
      const clips = await rank(found, "", ui);
      const p: Project = { id: fingerprint(f), name: f.name.replace(/\.[^.]+$/, ""), size: f.size, saved: Date.now(), info, transcript, clips, handle };
      setFile(f); setProject(p); setActive(clips[0]?.id ?? "");
      await saveProject(p).catch(() => {});
      track("found");
    } catch (e) { if ((e as Error).name !== "AbortError") setError((e as Error).message); }
    finally { void lock?.release(); setWork(undefined); }
  }, [language, trends]);

  const demo = useCallback(async () => {
    setError(""); setPlans({});
    try {
      const d = await loadDemo();
      const clips = findMoments(d.transcript, { limit: 6 }).map(toClip);
      setDemoPlan(d.plan); setFile(d.file);
      setProject({ id: "demo", name: "Soap podcast (sample)", size: d.file.size, saved: 0, info: { width: 1920, height: 1080, duration: d.transcript.duration, fps: 24, hasAudio: true }, transcript: d.transcript, clips, demo: true });
      setActive(clips[0].id);
      track("demo");
    } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    const f = takeFile();
    if (f) void start(f.file, undefined, f.job);
    else if (new URLSearchParams(location.search).has("demo")) { history.replaceState(null, "", at("/studio")); void demo(); }
  }, []); // eslint-disable-line
  useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (work) e.preventDefault(); }; addEventListener("beforeunload", warn); return () => removeEventListener("beforeunload", warn); }, [work]);
  useEffect(() => { if (!project || project.demo) return; const t = setTimeout(() => void saveProject(project).catch(() => {}), 600); return () => clearTimeout(t); }, [project]);

  const src = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  const clip = project?.clips.find((c) => c.id === active);
  const frameKey = clip ? `${clip.start.toFixed(1)}-${clip.end.toFixed(1)}` : "";
  const facesFor = useCallback(async (c: Clip): Promise<Plan | null> => {
    if (demoPlan) return c.layout === "auto" || c.layout === "follow" ? demoPlan : c.layout === "fit" ? { layout: "fit", people: [] } : { layout: "split", people: [0.292, 0.708].map((x) => [{ t: 0, x, y: 0.5, h: 0.4, cut: false }]) };
    if (c.layout === "fit") return { layout: "fit", people: [] };
    const key = `${c.start.toFixed(1)}-${c.end.toFixed(1)}`;
    const samples = plans[key] ?? (await scanFaces({ file: file!, start: c.start, end: c.end })).samples;
    if (!plans[key]) setPlans((p) => ({ ...p, [key]: samples }));
    return makePlan(samples, c.layout);
  }, [file, plans, demoPlan]);
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    if (!clip || !file) return;
    let on = true;
    setFraming(!plans[frameKey] && !demoPlan);
    const t = setTimeout(() => facesFor(clip).then((p) => { if (on) { setPlan(p); setFraming(false); } }).catch(() => { if (on) { setPlan({ layout: "fit", people: [] }); setFraming(false); } }), 150);
    return () => { on = false; clearTimeout(t); };
  }, [frameKey, clip?.layout, file, demoPlan]); // eslint-disable-line

  const change = (given: Partial<Clip>) => {
    // A new cut needs new lines; a new pace needs the lines read again.
    const patch = clip?.dub ? given.start !== undefined || given.end !== undefined ? { ...given, dub: undefined } : given.tighten !== undefined ? { ...given, dub: { ...clip.dub, made: undefined } } : given : given;
    setProject((p) => p && { ...p, clips: p.clips.map((c) => (c.id === active ? { ...c, ...patch } : c)) });
  };
  const changeWord = (i: number, t: string) => setProject((p) => p && { ...p, transcript: { ...p.transcript, words: t.trim() ? p.transcript.words.map((w, k) => (k === i ? { ...w, t: t.trim() } : w)) : p.transcript.words.filter((_, k) => k !== i) } });
  const again = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSearching(true);
    const clips = await rank(findMoments(project.transcript, { steer, trends: await trends() }), steer, ui);
    const keep = project.clips.filter((c) => c.exported);
    setProject({ ...project, clips: [...clips, ...keep.filter((k) => !clips.some((c) => c.id === k.id))] });
    setActive(clips[0]?.id ?? "");
    setSearching(false);
  };
  const useKit = (id: string) => { setKitId(id || undefined); const k = kits.find((x) => x.id === id); if (k && project) setProject({ ...project, clips: project.clips.map((c) => ({ ...c, accent: k.accent, captions: k.captions })) }); };

  if (work) return <Working work={work} onStop={() => stop.current?.abort()} />;
  if (!project || !file) return <Start error={error} language={language} setLanguage={setLanguage} onFile={start} onDemo={demo} onOpen={(p, f) => { setProject(p); setFile(f); setActive(p.clips[0]?.id ?? ""); setPlans({}); setDemoPlan(undefined); setError(""); }} />;

  const words = project.transcript.words;
  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-28 sm:px-6 lg:pb-10">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{project.name}</h1>
        {kits.length > 0 && <select aria-label={t("Brand kit")} className="field !min-h-10 !w-auto text-sm" value={kitId ?? ""} onChange={(e) => useKit(e.target.value)}><option value="">{t("No brand kit")}</option>{kits.map((k) => <option key={k.id} value={k.id}>{k.name || t("Brand kit")}</option>)}</select>}
        {rights.batch && project.clips.length > 1 && <button className="btn btn-dark btn-small" onClick={() => setExporting(project.clips)}>{t("Export all {clips}", { clips: project.clips.length })}</button>}
        <button className="btn btn-dark btn-small" onClick={() => { player.current?.pause(); setProject(undefined); setFile(undefined); setPlan(null); }}>{t("New video")}</button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(260px,380px)_1fr] xl:grid-cols-[340px_400px_1fr] xl:gap-10">
        <section aria-label={t("Moments")} className="order-2 min-w-0 lg:order-1">
          <form onSubmit={again} className="mb-4 flex gap-2">
            <input className="field !min-h-11 text-[15px]" value={steer} onChange={(e) => setSteer(e.target.value)} placeholder={t("Looking for something specific?")} aria-label={t("Describe the moments you want")} />
            <button className="btn btn-dark btn-small shrink-0" disabled={searching}>{searching ? t("Looking") : t("Find")}</button>
          </form>
          <ol className="thin-scroll -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:max-h-[calc(100dvh-230px)] lg:flex-col lg:overflow-x-hidden lg:px-0">
            {project.clips.map((c) => {
              const on = c.id === active;
              return (
                <li key={c.id} className="w-[78vw] max-w-80 shrink-0 snap-center lg:w-auto lg:max-w-none">
                  <button onClick={() => setActive(c.id)} aria-pressed={on} className={`h-full w-full rounded-2xl p-4 text-start transition-colors ${on ? "bg-milk text-cola" : "bg-cola-2 hover:bg-[#5d2333]"}`}>
                    <span className="flex items-start justify-between gap-3"><b dir="auto" className="leading-snug">{c.title}</b><span className="display text-2xl" aria-label={t("Score {score}", { score: c.score })}>{c.score}</span></span>
                    {c.trend && <span className="mt-2 inline-block rounded-md bg-lemon px-2 py-0.5 text-sm font-semibold text-cola">{t("Trending: {trend}", { trend: c.trend })}</span>}
                    <ul className="mt-2 space-y-1 text-[14px] leading-snug opacity-90">{c.reasons.map((r) => <li key={r} dir="auto">{t(r)}</li>)}</ul>
                    <span className="mt-2.5 block text-[13px] tabular-nums opacity-80">{t(c.exported ? "{n} seconds, from {at}, exported" : "{n} seconds, from {at}", { n: Math.round(lengthOf(spansOf(c, words))), at: `${Math.floor(c.start / 60)}:${String(Math.floor(c.start % 60)).padStart(2, "0")}` })}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {!project.clips.length && <p className="rounded-2xl bg-cola-2 p-4">{t("Nothing matched. Describe it with words that are said in the video.")}</p>}
          {!rights.trends && <p className="mt-4 text-[14px] leading-snug text-milk/80"><T k="Creator also marks the moments that match what’s trending today. <a>See plans</a>" a={(x: React.ReactNode) => <Link href="/pricing" className="underline underline-offset-4">{x}</Link>} /></p>}
        </section>
        {clip && <>
          <section aria-label={t("Preview")} className="order-1 lg:sticky lg:top-4 lg:order-2 lg:self-start">
            <div className="relative mx-auto" style={{ maxWidth: clip.aspect === "9:16" ? "min(100%, max(220px, calc((100dvh - 290px) * 0.5625)))" : clip.aspect === "4:5" ? "min(100%, max(220px, calc((100dvh - 290px) * 0.8)))" : "100%" }}>
              <Player ref={player} src={src} clip={clip} plan={plan} words={words} watermark={rights.watermark} logo={kit?.logo} className="rounded-[20px]" />
              {framing && <p role="status" className="absolute top-3 start-3 rounded-lg bg-cola/85 px-3 py-1.5 text-sm">{t("Finding faces")}</p>}
            </div>
            <button className="btn btn-main mx-auto mt-4 hidden w-full max-w-[400px] lg:flex" onClick={() => { player.current?.pause(); setExporting([clip]); }}>{t("Export this clip")}</button>
          </section>
          <Editor key={clip.id} clip={clip} words={words} allStyles={rights.allStyles} dubs={rights.dubs} heard={project.transcript.lang} onChange={change} onWord={changeWord} onSeek={(t) => player.current?.seek(t)} />
          <div className="dark fixed inset-x-0 bottom-0 z-20 border-t border-cola-2 bg-cola p-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden"><button className="btn btn-main w-full" onClick={() => { player.current?.pause(); setExporting([clip]); }}>{t("Export this clip")}</button></div>
        </>}
      </div>
      {exporting && <ExportDialog project={project} file={file} clips={exporting} planFor={facesFor} logo={kit?.logo ?? undefined}
        onExported={(id, post) => setProject((p) => p && { ...p, clips: p.clips.map((c) => (c.id === id ? { ...c, exported: true, post } : c)) })} onClose={() => { setExporting(undefined); void refreshMe(); }} />}
    </div>
  );
}

function Start({ error, language, setLanguage, onFile, onDemo, onOpen }: { error: string; language: string; setLanguage: (l: string) => void; onFile: (f: File, h?: FileSystemFileHandle) => void; onDemo: () => void; onOpen: (p: Project, f: File) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null), depth = useRef(0);
  const [over, setOver] = useState(false), [recent, setRecent] = useState<Project[]>([]), [missing, setMissing] = useState<Project>();
  useEffect(() => { listProjects().then(setRecent).catch(() => {}); }, []);
  const choose = async () => {
    const pick = (window as any).showOpenFilePicker;
    if (!pick) return input.current?.click();
    try { const [h] = await pick({ types: [{ description: t("Video"), accept: { "video/*": [".mp4", ".mov", ".webm", ".mkv", ".m4v"] } }] }); onFile(await h.getFile(), h); } catch { /* closed the picker */ }
  };
  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 pb-20 sm:px-6 sm:pt-12"
      onDragEnter={(e) => { e.preventDefault(); depth.current++; setOver(true); }} onDragOver={(e) => e.preventDefault()} onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setOver(false); } }}
      onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
      <Mouth state={over ? "open" : "rest"} className="rounded-[clamp(32px,6vw,72px)] !bg-cola-2 [--tooth:clamp(34px,6vw,72px)]">
        <div className="relative z-[1] grid min-h-[400px] place-items-center content-center gap-5 px-6 py-24 text-center sm:min-h-[440px]">
          <h1 className="display text-4xl sm:text-6xl">{over ? t("Drop it in") : t("Feed me a video")}</h1>
          <p className="max-w-md text-lg text-milk/85">{t("A podcast, a stream or a talk you own. It stays on your device.")}</p>
          <div className="flex flex-wrap justify-center gap-3"><button className="btn btn-main min-h-14 px-7 text-lg" onClick={choose}>{t("Choose a video")}</button><button className="btn min-h-14 border-2 border-milk/30 px-6 text-lg hover:border-milk" onClick={onDemo}>{t("Try the sample")}</button></div>
          <label className="text-[15px] text-milk/85">{t("Spoken language")}{" "}<select value={language} onChange={(e) => setLanguage(e.target.value)} className="ms-1 min-h-10 rounded-lg bg-cola px-2 text-milk">{LANGUAGES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>
          <input ref={input} type="file" accept="video/*,.mkv,.mov" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
        </div>
      </Mouth>
      {error && <div className="mt-6"><Notice>{error}</Notice></div>}
      {missing && <div className="mt-6"><Notice>{t("To open “{name}”, choose the same video file again. Your clips and edits are saved.", { name: missing.name })}</Notice></div>}
      {recent.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">{t("Your videos")}</h2>
          <ul className="mt-4 divide-y divide-cola-2">
            {recent.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <button className="min-w-0 flex-1 rounded-lg py-2 text-start hover:text-gum" onClick={async () => { const f = await reopen(p); if (f) onOpen(p, f); else { setMissing(p); void choose(); } }}><b className="block truncate">{p.name}</b><span className="text-[15px] text-milk/80">{t("{clips} moments, {duration} min", { clips: p.clips.length, duration: Math.max(1, Math.round(p.info.duration / 60)) })}</span></button>
                <button className="btn btn-dark btn-small" onClick={async () => { await removeProject(p.id); setRecent((r) => r.filter((x) => x.id !== p.id)); }} aria-label={t("Remove {name} from this list", { name: p.name })}>{t("Remove")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Working({ work, onStop }: { work: Work; onStop: () => void }) {
  const t = useT();
  const p = work.progress, began = useRef(0);
  if (p?.stage === "listening" && !began.current) began.current = Date.now();
  const ratio = p?.ratio ?? 0;
  const left = p?.stage === "listening" && ratio > 0.04 ? ((Date.now() - began.current) / ratio) * (1 - ratio) / 1000 : 0;
  const label = work.ranking ? msg("Choosing the best bits") : !p ? msg("Opening your video") : p.stage === "model" ? msg("Getting the speech reader ready") : msg("Listening to every word");
  const said = p?.stage === "listening" ? p.words.slice(-26).map((w) => w.t).join(" ") : "";
  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
      <Mouth state="chew" className="rounded-[clamp(32px,6vw,72px)] !bg-cola-2 [--tooth:clamp(34px,6vw,72px)]">
        <div className="relative z-[1] grid min-h-[380px] place-items-center content-center gap-4 px-8 py-24 text-center sm:min-h-[440px]">
          <h1 className="display text-4xl sm:text-5xl" aria-live="polite">{t(label)}</h1>
          <p dir="auto" className="min-h-20 max-w-xl text-lg leading-snug text-milk/85" aria-hidden>{said || (p?.stage === "model" ? t("This downloads once and is kept for next time.") : "")}</p>
          <div className="h-3 w-full max-w-md overflow-hidden rounded-full bg-cola" role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={t(label)}><div className="h-full rounded-full bg-gum transition-[width] duration-500" style={{ width: `${work.ranking ? 100 : ratio * 100}%` }} /></div>
          <p className="min-h-6 text-[15px] tabular-nums text-milk/85">{work.ranking ? "" : left ? (left > 90 ? t("About {left} minutes left", { left: Math.round(left / 60) }) : t("Less than two minutes left")) : ""}</p>
        </div>
      </Mouth>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4"><p className="max-w-md text-[15px] text-milk/85">{t("Keep this tab open. Your computer is doing the work, so other apps may feel slower.")}</p><button className="btn btn-dark" onClick={onStop}>{t("Stop")}</button></div>
    </div>
  );
}
export { ApiError };
