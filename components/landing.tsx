"use client";
import { msg } from "@/lib/msg";
import { Link, usePlace, useT } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/api";
import { loadDemo, type Demo } from "@/lib/engine/demo";
import { findMoments, toClip } from "@/lib/engine/moments";
import type { CaptionStyle } from "@/lib/engine/types";
import { handOff } from "@/lib/handoff";
import { Mouth } from "./mouth";
import { Player, type PlayerHandle } from "./player";

export function Hero() {
  const t = useT();
  const router = useRouter(), at = usePlace(), input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"rest" | "open" | "bite">("rest");
  const depth = useRef(0);
  const take = (file?: File) => {
    if (!file) return setState("rest");
    handOff(file);
    setState("bite");
    setTimeout(() => router.push(at("/studio")), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420);
  };
  return (
    <section className="bg-gum" onDragEnter={(e) => { e.preventDefault(); depth.current++; setState("open"); }} onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setState("rest"); } }} onDrop={(e) => { e.preventDefault(); depth.current = 0; take(e.dataTransfer.files[0]); }}>
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10 sm:pb-24">
        <h1 className="display text-[clamp(3.1rem,11.2vw,9.6rem)]">{t("Long videos in.")}<br />{t("Best bits out.")}</h1>
        <Mouth state={state} teeth={9} className="mt-6 rounded-[clamp(36px,7vw,96px)] [--tooth:clamp(40px,7vw,92px)] sm:mt-9">
          <div className="relative z-[1] mx-auto grid min-h-[430px] max-w-4xl place-items-center content-center gap-5 px-6 py-24 text-center text-milk sm:min-h-[480px] sm:py-32">
            <p className="max-w-xl text-lg leading-snug sm:text-2xl">{t("Feed me a podcast, a stream or a talk. I find the moments worth posting and hand back vertical clips with captions.")}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button className="btn btn-main min-h-14 px-7 text-lg" onClick={() => input.current?.click()}>{t("Choose a video")}</button>
              <Link href="/studio?demo=1" className="btn min-h-14 border-2 border-milk/30 px-6 text-lg text-milk hover:border-milk">{t("Try the sample")}</Link>
            </div>
            <p className="text-[15px] text-milk/80">{t("No account needed to look. Your video stays on your device.")}</p>
            <input ref={input} type="file" accept="video/*,.mkv,.mov" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => take(e.target.files?.[0])} />
          </div>
        </Mouth>
      </div>
    </section>
  );
}

export const STYLE_NAMES: [Exclude<CaptionStyle, "none">, string][] = [["loud", msg("Loud")], ["clean", msg("Clean")], ["karaoke", msg("Karaoke")], ["single", msg("One word")], ["boxed", msg("Boxed")]];

/** The product itself, running on the sample podcast. */
export function LiveDemo() {
  const t = useT();
  const box = useRef<HTMLElement>(null), player = useRef<PlayerHandle>(null);
  const [demo, setDemo] = useState<Demo>(), [index, setIndex] = useState(0), [style, setStyle] = useState<CaptionStyle>("loud");
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); loadDemo().then(setDemo).catch(() => {}); } }, { rootMargin: "400px" });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  const src = useMemo(() => (demo ? URL.createObjectURL(demo.file) : ""), [demo]);
  const found = useMemo(() => (demo ? findMoments(demo.transcript, { limit: 3 }) : []), [demo]);
  const clip = useMemo(() => found[index] && { ...toClip(found[index], index), captions: style }, [found, index, style]);
  const bars = useMemo(() => { const l = demo?.transcript.loudness ?? []; const top = Math.max(...l, 0.01); return l.map((v) => v / top); }, [demo]);
  const length = demo?.transcript.duration ?? 109;

  return (
    <section ref={box} className="dark bg-cola text-milk">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
        <h2 className="display max-w-3xl text-4xl sm:text-6xl">{t("This is it working, on a made-up podcast about soap")}</h2>
        <div dir="ltr" className="relative mt-10 h-24" aria-hidden>
          <div className="flex h-full items-center gap-[2px]">{Array.from({ length: 109 }, (_, i) => <span key={i} className="flex-1 rounded-full bg-gum/35" style={{ height: `${12 + 80 * (bars[i] ?? 0.2)}%` }} />)}</div>
          {found.map((m, i) => (
            <button key={m.start} tabIndex={-1} onClick={() => setIndex(i)} className={`absolute inset-y-0 rounded-xl border-3 transition-colors ${i === index ? "border-lemon bg-lemon/20" : "border-gum/60 hover:bg-gum/15"}`} style={{ left: `${(m.start / length) * 100}%`, width: `${((m.end - m.start) / length) * 100}%` }} />
          ))}
        </div>
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_330px_1fr] lg:gap-14">
          <div className="order-2 lg:order-1">
            <h3 className="text-xl font-bold">{t("It finds the moments")}</h3>
            <ol className="mt-4 space-y-3">
              {found.map((m, i) => (
                <li key={m.start}>
                  <button onClick={() => { setIndex(i); player.current?.play(); }} aria-pressed={i === index} className={`w-full rounded-2xl p-4 text-start transition-colors ${i === index ? "bg-milk text-cola" : "bg-cola-2 hover:bg-[#5d2333]"}`}>
                    <span className="flex items-baseline justify-between gap-3"><b dir="auto" className="text-[17px] leading-snug">{m.title}</b><span className="display text-2xl">{m.score}</span></span>
                    {i === index && <ul className="mt-2 space-y-1 text-[15px]">{m.reasons.map((r) => <li key={r} className="flex gap-2"><span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-cherry" />{t(r)}</li>)}</ul>}
                  </button>
                </li>
              ))}
              {!found.length && [0, 1, 2].map((i) => <li key={i} className="h-20 rounded-2xl bg-cola-2" />)}
            </ol>
          </div>
          <div className="order-1 mx-auto w-full max-w-[330px] lg:order-2">
            {clip ? <Player ref={player} src={src} clip={clip} plan={demo!.plan} words={demo!.transcript.words} startMuted autoPlay className="rounded-frame" /> : <div className="aspect-[9/16] rounded-frame bg-cola-2" />}
          </div>
          <div className="order-3">
            <h3 className="text-xl font-bold">{t("You pick how it talks")}</h3>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("Caption style")}>
              {STYLE_NAMES.map(([id, name]) => <button key={id} onClick={() => setStyle(id)} aria-pressed={style === id} className={`btn ${style === id ? "bg-gum text-cola" : "btn-dark"}`}>{t(name)}</button>)}
            </div>
            <p className="mt-6 max-w-sm leading-relaxed text-milk/85">{t("Captions light up word by word. The frame follows whoever is on screen, or stacks two people. Long pauses and every “um” are cut for you, and you can put them back.")}</p>
            <Link href="/studio?demo=1" onClick={() => track("demo")} className="btn btn-main mt-6">{t("Edit this sample yourself")}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
