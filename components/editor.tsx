"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Aspect, Clip, Layout, Word } from "@/lib/engine/types";
import { isFiller } from "@/lib/engine/moments";
import { FREE_STYLES } from "@/lib/plans";
import { STYLE_NAMES } from "./landing";

const COLORS = ["#FFE14A", "#FF9ECF", "#7CF5B0", "#7FD6FF", "#FF7A5C", "#FFFFFF"];
const LAYOUTS: [Layout | "auto", string][] = [["auto", "Automatic"], ["follow", "Follow the face"], ["split", "Two people"], ["fit", "Whole picture"]];
const ASPECTS: [Aspect, string][] = [["9:16", "TikTok, Reels, Shorts"], ["4:5", "Instagram feed"], ["1:1", "Square"], ["16:9", "Wide"]];

type Props = { clip: Clip; words: Word[]; allStyles: boolean; onChange: (p: Partial<Clip>) => void; onWord: (i: number, t: string) => void; onSeek: (t: number) => void };

export function Editor({ clip, words, allStyles, onChange, onWord, onSeek }: Props) {
  const choice = (on: boolean) => `btn btn-small ${on ? "bg-gum text-cola" : "btn-dark"}`;
  return (
    <section aria-label="Edit" className="order-3 min-w-0 space-y-8">
      <div>
        <h2 className="mb-3 font-bold">Captions</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Caption style">
          {STYLE_NAMES.map(([id, name]) => {
            const locked = !allStyles && !FREE_STYLES.includes(id);
            return <button key={id} aria-pressed={clip.captions === id} onClick={() => onChange({ captions: id })} className={choice(clip.captions === id)}>{name}{locked && <svg viewBox="0 0 20 20" className="size-3.5" fill="currentColor" role="img" aria-label="paid plan"><path d="M6 9V6a4 4 0 0 1 8 0v3h1a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h1Zm2 0h4V6a2 2 0 0 0-4 0v3Z" /></svg>}</button>;
          })}
          <button aria-pressed={clip.captions === "none"} onClick={() => onChange({ captions: "none" })} className={choice(clip.captions === "none")}>Off</button>
        </div>
        {!allStyles && !FREE_STYLES.includes(clip.captions) && <p className="mt-3 text-[15px] text-milk/85">You can preview this style. Exporting it needs <Link className="underline underline-offset-4" href="/pricing">Creator</Link>.</p>}
        {clip.captions !== "none" && <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex items-center gap-1" role="group" aria-label="Highlight color">
            {COLORS.map((c) => <button key={c} aria-label={`Highlight ${c}`} aria-pressed={clip.accent === c} onClick={() => onChange({ accent: c })} className="grid size-11 place-items-center rounded-full"><span className={`size-7 rounded-full ${clip.accent === c ? "ring-3 ring-milk ring-offset-3 ring-offset-cola" : ""}`} style={{ background: c }} /></button>)}
          </div>
          <label className="flex items-center gap-3 text-[15px]">Height<input type="range" min={0.2} max={0.85} step={0.01} value={1.05 - clip.captionY} onChange={(e) => onChange({ captionY: 1.05 - Number(e.target.value) })} className="w-36" /></label>
        </div>}
      </div>
      <div>
        <h2 className="mb-3 font-bold"><label htmlFor="headline">Opening title</label></h2>
        <input id="headline" dir="auto" className="field" maxLength={90} value={clip.headline} placeholder="Shown for the first 4 seconds. Leave empty for none." onChange={(e) => onChange({ headline: e.target.value })} />
      </div>
      <div className="grid gap-8 xl:grid-cols-2">
        <div><h2 className="mb-3 font-bold">Framing</h2><div className="flex flex-wrap gap-2" role="group" aria-label="Framing">{LAYOUTS.map(([id, name]) => <button key={id} aria-pressed={clip.layout === id} onClick={() => onChange({ layout: id })} className={choice(clip.layout === id)}>{name}</button>)}</div></div>
        <div><h2 className="mb-3 font-bold">Shape</h2><div className="flex flex-wrap gap-2" role="group" aria-label="Shape">{ASPECTS.map(([id, use]) => <button key={id} title={use} aria-label={`${id}, for ${use}`} aria-pressed={clip.aspect === id} onClick={() => onChange({ aspect: id })} className={choice(clip.aspect === id)}>{id}</button>)}</div></div>
      </div>
      <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-gum" checked={clip.tighten} onChange={(e) => onChange({ tighten: e.target.checked })} /><span><b>Cut the pauses and the ums</b></span></label>
      <Trim clip={clip} words={words} onChange={onChange} onWord={onWord} onSeek={onSeek} />
    </section>
  );
}

function Trim({ clip, words, onChange, onWord, onSeek }: Omit<Props, "allStyles">) {
  const [picked, setPicked] = useState<number>(), [text, setText] = useState(""), box = useRef<HTMLDivElement>(null);
  const near = words.map((w, i) => ({ w, i })).filter(({ w }) => w.e > clip.start - 25 && w.s < clip.end + 25);
  useEffect(() => { // bring the start of the clip into view inside the box, without moving the page
    const el = box.current?.querySelector<HTMLElement>("[data-first]");
    if (el && box.current) box.current.scrollTop = el.offsetTop - 40;
  }, []);
  const inside = (w: Word) => w.s >= clip.start - 0.05 && w.e <= clip.end + 0.3;
  const first = near.find(({ w }) => inside(w))?.i;
  const pick = (i: number) => { setPicked(i); setText(words[i].t); onSeek(words[i].s); };
  const w = picked === undefined ? undefined : words[picked];
  return (
    <div>
      <h2 className="font-bold">Words</h2>
      <p className="mt-1 mb-3 text-[15px] text-milk/85">Pick a word to start or end the clip there, or to fix its spelling.</p>
      <div className="mb-3 flex min-h-11 flex-wrap items-center gap-2">
        {w ? <>
          <input aria-label="Spelling" dir="auto" className="field !min-h-10 !w-36 text-[15px]" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text !== w.t && onWord(picked!, text)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          <button className="btn btn-dark btn-small" disabled={w.s >= clip.end - 3} onClick={() => onChange({ start: Math.max(0, w.s - 0.12) })}>Start here</button>
          <button className="btn btn-dark btn-small" disabled={w.e <= clip.start + 3 || w.e - clip.start > 180} onClick={() => onChange({ end: w.e + 0.25 })}>End here</button>
        </> : <span className="text-[15px] text-milk/70">No word picked</span>}
      </div>
      <div ref={box} dir="auto" className="thin-scroll relative max-h-72 overflow-y-auto rounded-2xl bg-cola-2 p-4 leading-[2.1]">
        {near.map(({ w: x, i }) => (
          <button key={i} data-first={i === first ? "" : undefined} onClick={() => pick(i)} aria-pressed={picked === i}
            className={`rounded px-[3px] ${picked === i ? "bg-lemon text-cola" : inside(x) ? "text-milk hover:bg-cola" : "text-milk/55 hover:text-milk"} ${isFiller(x.t) && clip.tighten && inside(x) ? "line-through" : ""}`}>{x.t}</button>
        ))}
      </div>
    </div>
  );
}
