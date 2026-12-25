"use client";
import { msg } from "@/lib/msg";
import { useRef, useState } from "react";
import { api, ApiError, track, useMe } from "@/lib/api";
import { speak } from "@/lib/engine";
import { dubKey, fit, linesOf, slots } from "@/lib/engine/timeline";
import type { Clip, Dub, DubLine, Spoken, Word } from "@/lib/engine/types";
import { VOICE_LANGS, VOICES } from "@/lib/engine/voice";
import { Link, T, useLang, useT } from "@/lib/i18n";
import { Dialog } from "./dialog";
import { Notice } from "./shell";
import { SignIn } from "./signin";

const saidBefore = new Map<string, Spoken>(); // lines that didn't change aren't read again

/** Dubbing and voice changing: translate the lines or keep them, then read them in time with the picture. */
export function VoicePanel({ clip, words, heard, allowed, onChange }: { clip: Clip; words: Word[]; heard: string; allowed: boolean; onChange: (p: Partial<Clip>) => void }) {
  const t = useT(), ui = useLang(), me = useMe(), dub = clip.dub;
  const from = VOICE_LANGS.some(([c]) => c === heard) ? heard : "en";
  const [lang, setLang] = useState(dub?.lang ?? (from === ui ? (ui === "en" ? "fr" : "en") : ui)), [voice, setVoice] = useState(dub?.voice ?? "F1"), [second, setSecond] = useState(dub?.second), [work, setWork] = useState<{ label: string; ratio: number }>(), [error, setError] = useState(""), [signin, setSignin] = useState(false);
  const stop = useRef(false);
  const stale = dub && (!dub.made || dub.made.key !== dubKey(clip, dub));

  const read = async (d: Dub) => {
    const lines = d.lines, room = slots(clip, words, lines), said: (Spoken | null)[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].say.trim();
      if (stop.current) return;
      if (!line) { said.push(null); continue; }
      setWork({ label: t("Reading line {n} of {all}", { n: i + 1, all: lines.length }), ratio: 0.15 + (i / lines.length) * 0.85 });
      const voice = (lines[i].other && d.second) || d.voice;
      const say = async (speed: number) => {
        const key = `${voice}|${d.lang}|${speed.toFixed(2)}|${line}`;
        if (!saidBefore.has(key)) saidBefore.set(key, await speak({ line, voice, lang: d.lang, speed }, (r) => setWork({ label: t("Downloading the voices, once"), ratio: r * 0.15 })));
        return saidBefore.get(key)!;
      };
      let s = await say(1.05);
      // Too long for its moment: read it again a little faster. What still doesn't fit slows the picture instead.
      if (s.seconds > room[i] + 0.15) s = await say(Math.min(1.35, 1.05 * (s.seconds / Math.max(0.3, room[i]))));
      said.push(s);
    }
    if (said.every((s) => !s)) throw new Error(msg("There are no words to read. Write at least one line."));
    onChange({ dub: { ...d, made: { ...fit(clip, words, lines, said), key: dubKey(clip, d) } } });
    track("dub");
  };
  const start = async (again = false) => {
    setError(""); stop.current = false;
    if (lang !== from && !again && !me?.user) return setSignin(true);
    try {
      let d: Dub;
      if (again && dub) d = { ...dub, voice, second, made: undefined };
      else {
        const lines = linesOf(words, clip);
        if (!lines.length) throw new Error(msg("There are no words to read. Write at least one line."));
        if (lang === from) lines.forEach((l) => (l.say = l.from));
        else {
          setWork({ label: t("Translating"), ratio: 0.04 });
          try { const r = await api<{ lines: string[] }>("/ai/translate", { lines: lines.map((l) => l.from), from, to: lang }); lines.forEach((l, i) => (l.say = r.lines[i])); }
          catch (e) { if ((e as ApiError).code === "ai-off") onChange({ dub: { lang, voice, second, under: 0.12, lines } }); throw e; }
        }
        lines.forEach((l) => (l.other = dub?.lines.find((o) => o.s === l.s)?.other)); // who says what survives a change of language
        d = { lang, voice, second, under: dub?.under ?? 0, lines };
        onChange({ dub: d });
      }
      await read(d);
    } catch (e) { setError((e as Error).message); }
    setWork(undefined);
  };
  const edit = (i: number, p: Partial<DubLine>) => dub && onChange({ dub: { ...dub, lines: dub.lines.map((l, k) => (k === i ? { ...l, ...p } : l)) } });
  const nameOf = (v: string) => t(VOICES.find(([id]) => id === v)![1]).split(/[,،]/)[0];

  return (
    <div>
      <h2 className="font-bold">{t("Voice and language")}</h2>
      <p className="mt-1 mb-3 text-[15px] text-milk/85">{t("Dub this clip into another language, or keep the words and change who says them.")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[15px]">{t("Language")}<select className="field mt-1.5" value={lang} onChange={(e) => setLang(e.target.value)}>{VOICE_LANGS.map(([c, n]) => <option key={c} value={c}>{c === from ? t("{name}, as spoken", { name: n }) : n}</option>)}</select></label>
        <label className="text-[15px]">{t("Voice")}<select className="field mt-1.5" value={voice} onChange={(e) => setVoice(e.target.value)}>{VOICES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>
        {dub && <label className="text-[15px] sm:col-span-2">{t("Second voice, for another speaker")}<select className="field mt-1.5" value={second ?? ""} onChange={(e) => { const v = e.target.value || undefined; setSecond(v); onChange({ dub: { ...dub, second: v } }); }}><option value="">{t("Just one voice")}</option>{VOICES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {work ? <><div className="h-3 min-w-40 flex-1 overflow-hidden rounded-full bg-cola-2" role="progressbar" aria-label={work.label} aria-valuenow={Math.round(work.ratio * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-gum transition-[width]" style={{ width: `${work.ratio * 100}%` }} /></div><span role="status" className="text-[15px]">{work.label}</span><button className="btn btn-dark btn-small" onClick={() => { stop.current = true; }}>{t("Stop")}</button></>
          : <><button className="btn btn-small bg-gum text-cola hover:bg-gum-soft" onClick={() => void start(!!dub && dub.lang === lang)}>{lang === from ? t("Change the voice") : dub && dub.lang === lang ? t("Read it again") : t("Dub this clip")}</button>
            {dub && <button className="btn btn-dark btn-small" onClick={() => { onChange({ dub: undefined }); setError(""); }}>{t("Back to the original")}</button>}</>}
      </div>
      {error && <div className="mt-3"><Notice>{t(error)}</Notice></div>}
      {dub && !work && stale && <p className="mt-3 text-[15px]" role="status">{t("The lines, the voice or the cut changed. Read it again to hear the new version.")}</p>}
      {dub && !allowed && <p className="mt-3 text-[15px] text-milk/85"><T k="You can preview this voice. Exporting it needs <a>Creator</a>." a={(x: React.ReactNode) => <Link href="/pricing" className="underline underline-offset-4">{x}</Link>} /></p>}
      {dub && <>
        <label className="mt-4 flex flex-wrap items-center gap-3 text-[15px]">{t("Original sound underneath")}<input type="range" min={0} max={0.4} step={0.02} value={dub.under} onChange={(e) => onChange({ dub: { ...dub, under: Number(e.target.value) } })} className="w-36" /></label>
        <ol className="thin-scroll mt-4 max-h-96 space-y-2 overflow-y-auto rounded-2xl bg-cola-2 p-3">
          {dub.lines.map((l, i) => <li key={i}><div className="flex items-end justify-between gap-3"><p dir="auto" className="px-1 text-[13px] text-milk/75">{l.from}</p>
            {second && <button className={`min-h-9 shrink-0 rounded-lg px-2.5 text-[13px] font-semibold ${l.other ? "bg-lemon text-cola" : "bg-gum text-cola"}`} aria-label={t("Line {n} is read by {name}. Switch voice", { n: i + 1, name: nameOf(l.other ? second : voice) })} onClick={() => edit(i, { other: !l.other })}>{nameOf(l.other ? second : voice)}</button>}</div><textarea dir="auto" lang={dub.lang} rows={2} maxLength={900} aria-label={t("Line {n}", { n: i + 1 })} className="mt-1 w-full resize-y rounded-lg bg-cola p-2.5 text-[15px] leading-snug focus:outline-2 focus:outline-gum" value={l.say} onChange={(e) => edit(i, { say: e.target.value })} /></li>)}
        </ol>
      </>}
      {signin && <Dialog title={t("Sign in to translate")} onClose={() => setSignin(false)}><p className="mb-5">{t("It’s free. Your video stays open here.")}</p><SignIn popup onDone={() => { setSignin(false); void start(); }} /></Dialog>}
    </div>
  );
}
