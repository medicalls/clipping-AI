"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { beatsOf, captionGroups, drawCard, drawFrame, loadFonts, sceneWords, SIZES } from "@/lib/engine/draw";
import { CARD_SECONDS, lengthOf, rateAt, spansOf, toOut, toSource, wav } from "@/lib/engine/timeline";
import type { Plan } from "@/lib/engine/reframe";
import type { Clip, Word } from "@/lib/engine/types";

let fonts: Promise<void> | undefined;
export type PlayerHandle = { play: () => void; pause: () => void; seek: (sourceTime: number) => void };
type Props = {
  src: string; clip: Clip; plan: Plan | null; words: Word[]; watermark?: boolean; logo?: string | null; autoPlay?: boolean; startMuted?: boolean; loop?: boolean;
  controls?: boolean; className?: string; onTime?: (t: number) => void; ref?: Ref<PlayerHandle>;
};
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** Draws the clip exactly as the export will, from a hidden video element. */
export function Player({ src, clip, plan, words, watermark = false, logo, autoPlay = false, startMuted = false, loop = true, controls = true, className = "", onTime, ref }: Props) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false), [muted, setMuted] = useState(startMuted), [elapsed, setElapsed] = useState(0), [image, setImage] = useState<HTMLImageElement>();
  const audio = useRef<HTMLAudioElement>(null), made = clip.dub?.made;
  const [cardImage, setCardImage] = useState<HTMLImageElement>();
  const ranges = useMemo(() => spansOf(clip, words), [words, clip.start, clip.end, clip.tighten, made]); // eslint-disable-line
  const said = useMemo(() => sceneWords(clip, words, ranges, (t) => toOut(ranges, t)), [words, ranges, made]); // eslint-disable-line
  const groups = useMemo(() => captionGroups(said, clip.captions), [said, clip.captions]), beats = useMemo(() => beatsOf(said), [said]);
  const spoken = useMemo(() => (made ? URL.createObjectURL(wav(made.audio)) : ""), [made]);
  useEffect(() => () => { if (spoken) URL.revokeObjectURL(spoken); }, [spoken]);
  const length = lengthOf(ranges), total = length + (clip.card ? CARD_SECONDS : 0);
  const live = useRef({ clip, plan, groups, beats, ranges, watermark, logo: image, cardImage, loop, onTime });
  live.current = { clip, plan, groups, beats, ranges, watermark, logo: image, cardImage, loop, onTime };
  const closing = useRef(0); // when the closing screen began, 0 while the video plays

  useEffect(() => { if (!clip.card?.picture) return setCardImage(undefined); const img = new Image(); img.onload = () => setCardImage(img); img.src = clip.card.picture; }, [clip.card?.picture]);
  useEffect(() => {
    if (!logo) return setImage(undefined);
    const img = new Image();
    img.onload = () => setImage(img);
    img.src = logo;
  }, [logo]);

  const go = (t: number) => { closing.current = 0; if (video.current) video.current.currentTime = t; };
  const play = () => { const v = video.current; if (v) { closing.current = 0; if (v.currentTime >= clip.end - 0.1 || v.currentTime < clip.start - 0.1) go(ranges[0].s0); void v.play().catch(() => setPlaying(false)); } };
  useImperativeHandle(ref, () => ({ play, pause: () => video.current?.pause(), seek: go }));

  useEffect(() => { go(ranges[0].s0); if (autoPlay && !matchMedia("(prefers-reduced-motion: reduce)").matches) play(); }, [src, clip.id]); // eslint-disable-line

  useEffect(() => {
    fonts ??= loadFonts(document.fonts).catch(() => {});
    let raf = 0, stopped = false, last = "";
    const [W, H] = SIZES[clip.aspect];
    const c = canvas.current!;
    // Drawing at the size on screen keeps phones smooth; the export always uses full size.
    const k = Math.min(1, (c.clientWidth * Math.min(2, devicePixelRatio)) / W || 0.5);
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    const ctx = c.getContext("2d", { alpha: false })!;
    const tick = () => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      const v = video.current, s = live.current;
      if (!v || v.readyState < 2) return;
      let t = v.currentTime;
      const end = lengthOf(s.ranges), finish = () => { closing.current = 0; v.currentTime = s.ranges[0].s0; if (s.loop) void v.play().catch(() => {}); };
      if (closing.current) {
        const age = (performance.now() - closing.current) / 1000;
        if (age > CARD_SECONDS || !s.clip.card) return finish();
        ctx.setTransform(k, 0, 0, k, 0, 0);
        drawCard(ctx, W, H, age, s.clip.card, s.clip.accent, s.cardImage, s.logo, s.watermark);
        setElapsed(end + age);
        return;
      }
      if (!v.paused) {
        if (!s.ranges.some((r) => t >= r.s0 - 0.01 && t < r.s1)) {
          const next = s.ranges.find((r) => r.s0 > t);
          if (next && t > s.clip.start - 0.2) { v.currentTime = next.s0; return; }
          v.pause(); audio.current?.pause();
          if (s.clip.card) { closing.current = performance.now(); return; }
          finish();
          return;
        }
      }
      t = Math.min(t, s.clip.end);
      const now = toOut(s.ranges, t), voice = audio.current;
      const rate = rateAt(s.ranges, t); if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = Math.max(0.25, Math.min(2, rate));
      if (voice?.src) { // the new voice leads, the picture keeps up with it
        if (v.paused !== voice.paused) { if (v.paused) voice.pause(); else { voice.currentTime = now; void voice.play().catch(() => {}); } }
        if (Math.abs(voice.currentTime - now) > 0.22) voice.currentTime = now;
      }
      const key = `${t}|${v.videoWidth}`;
      if (v.paused && key === last && !dirty.current) return;
      last = key; dirty.current = false;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawFrame(ctx, v, v.videoWidth, v.videoHeight, t, now, s);
      setElapsed(now);
      s.onTime?.(t);
    };
    void fonts!.then(() => { dirty.current = true; });
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [clip.aspect, src]);

  const dirty = useRef(true);
  dirty.current = true; // any new prop repaints a paused frame
  const [W, H] = SIZES[clip.aspect];

  return (
    <div className={`relative overflow-hidden bg-cola ${className}`} style={{ aspectRatio: `${W} / ${H}` }}>
      {made && <audio ref={audio} src={spoken} muted={muted} preload="auto" />}
      <video ref={video} src={src} muted={muted || (!!made && !clip.dub!.under)} playsInline preload="auto" className="pointer-events-none absolute size-px opacity-0" onPlay={(e) => { setPlaying(true); e.currentTarget.volume = made ? Math.min(1, clip.dub!.under) : 1; }} onPause={() => setPlaying(false)} onLoadedData={() => { dirty.current = true; if (video.current!.currentTime < clip.start - 0.2) go(ranges[0].s0); }} onSeeked={() => { dirty.current = true; }} />
      <canvas ref={canvas} className="block size-full" role="img" aria-label={t("Preview of the clip: {title}", { title: clip.title })} />
      <button type="button" onClick={() => (playing ? video.current?.pause() : play())} aria-label={playing ? t("Pause") : t("Play")} className="absolute inset-0 grid place-items-center">
        {!playing && <span className="grid size-18 place-items-center rounded-full bg-cola/75"><svg viewBox="0 0 24 24" className="ms-1 size-9 fill-milk" aria-hidden><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" /></svg></span>}
      </button>
      {controls && (
        <div dir="ltr" className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-cola/90 to-transparent px-3 pt-8 pb-2.5 text-milk">
          <span className="w-10 text-xs tabular-nums">{clock(elapsed)}</span>
          <input type="range" min={0} max={total} step={0.05} value={Math.min(elapsed, total)} onChange={(e) => go(toSource(ranges, Math.min(length - 0.05, Number(e.target.value))))} aria-label={t("Position in the clip")} className="h-6 min-w-0 flex-1" style={{ accentColor: "#FF9ECF" }} />
          <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? t("Turn sound on") : t("Turn sound off")} className="grid size-9 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />{muted ? <path d="m17 9 5 6m0-6-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}</svg>
          </button>
        </div>
      )}
    </div>
  );
}
