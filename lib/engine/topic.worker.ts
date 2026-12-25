import { CanvasSink } from "mediabunny";
import { open } from "./audio";
import { drawBackdrop } from "./backdrop";
import { captionGroups, drawFrame, loadFonts, SIZES } from "./draw";
import { FPS, level, openOutput } from "./encode";
import type { Aspect, CaptionStyle, Clip, Word } from "./types";

const RATE = 24000;
export type TopicScene = { audio: Float32Array; words: Word[]; seconds: number; picture?: Blob };
export type TopicJob = { id: string; scenes: TopicScene[]; title: string; captions: CaptionStyle; accent: string; aspect: Aspect; watermark: boolean; logo?: string };
let fonts: Promise<void> | undefined;

async function render(job: TopicJob) {
  await (fonts ??= loadFonts((self as any).fonts));
  const [W, H] = SIZES[job.aspect];
  const starts: number[] = [];
  let length = 0;
  for (const s of job.scenes) { starts.push(length); length += s.seconds; }
  length += 0.35;
  const audio = new Float32Array(Math.ceil(length * RATE));
  job.scenes.forEach((s, i) => audio.set(s.audio.subarray(0, audio.length - Math.round(starts[i] * RATE)), Math.round(starts[i] * RATE)));
  level([audio]);
  const words = job.scenes.flatMap((s, i) => s.words.map((w) => ({ ...w, s: w.s + starts[i], e: w.e + starts[i] })));
  // Voice loudness per frame, rounded off so the mouth moves like a mouth and not like a meter.
  const loud = Array.from({ length: Math.ceil(length * FPS) }, (_, i) => { let sum = 0; const a = Math.round((i / FPS) * RATE); for (let j = a; j < a + RATE / FPS && j < audio.length; j++) sum += audio[j] ** 2; return Math.min(1, Math.sqrt(sum / (RATE / FPS)) * 5); });
  for (let i = 1; i < loud.length; i++) loud[i] = Math.max(loud[i], loud[i - 1] * 0.72) * 0.6 + loud[i - 1] * 0.4;

  const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext("2d", { alpha: false })!;
  const picture = new OffscreenCanvas(W, H), pen = picture.getContext("2d", { alpha: false })!;
  pen.imageSmoothingQuality = "high";
  const clip = { id: "topic", start: 0, end: length, headline: "", layout: "follow", aspect: job.aspect, captions: job.captions, captionY: H > W ? 0.24 : 0.2, accent: job.accent, tighten: false, title: job.title, reasons: [], score: 0 } as Clip;
  const scene = { clip, plan: { layout: "follow" as const, people: [] }, groups: captionGroups(words, job.captions, 0, length), watermark: job.watermark, logo: job.logo ? await createImageBitmap(await (await fetch(job.logo)).blob()) : undefined };
  const out = await openOutput(canvas, { rate: RATE, channels: 1 });
  const frames = Math.floor(length * FPS);
  let at = -1, still: ImageBitmap | null = null, moving: AsyncGenerator<any> | null = null, input: ReturnType<typeof open> | null = null, shown: any = null;
  const close = async () => { still?.close(); still = null; await moving?.return(undefined); moving = null; input?.dispose(); input = null; shown = null; };

  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    let now = starts.length - 1; while (now > 0 && starts[now] > t) now--;
    if (now !== at) {
      await close();
      at = now;
      const file = job.scenes[now].picture;
      if (file?.type.startsWith("image/")) still = await createImageBitmap(file);
      else if (file) {
        input = open(file);
        const track = await input.getPrimaryVideoTrack();
        if (!track || !(await track.canDecode())) throw new Error(`This browser can't read the video in scene ${now + 1}. Choose another picture for it.`);
        const seconds = await track.computeDuration(), k = Math.min(1, 1440 / Math.min(track.displayWidth, track.displayHeight));
        const n = Math.ceil((now + 1 < starts.length ? starts[now + 1] : length) * FPS) - i;
        moving = new CanvasSink(track, { width: Math.round(track.displayWidth * k), height: Math.round(track.displayHeight * k), fit: "fill", poolSize: 2 })
          .canvasesAtTimestamps(Array.from({ length: n + 1 }, (_, j) => (j / FPS) % Math.max(0.1, seconds - 0.05))) as AsyncGenerator<any>;
      }
    }
    const age = t - starts[at], span = job.scenes[at].seconds;
    if (moving) { const { value } = await moving.next(); if (value) shown = value.canvas; }
    const src = still ?? shown;
    if (src) {
      const zoom = 1.04 + 0.1 * (at % 2 ? 1 - age / span : age / span), k = Math.max(W / src.width, H / src.height) * (still ? zoom : 1);
      pen.drawImage(src, (W - src.width * k) / 2, (H - src.height * k) / 2, src.width * k, src.height * k);
    } else drawBackdrop(pen, W, H, at, age, loud[i]);
    clip.captionY = src && H > W ? 0.68 : H > W ? 0.24 : 0.2;
    drawFrame(ctx, picture, W, H, t, t, scene);
    if (i % FPS === 0) await out.addAudio([audio.slice(i * (RATE / FPS), i * (RATE / FPS) + RATE)], RATE, i / FPS);
    await out.video.add(t, 1 / FPS);
    if (i % 10 === 0) self.postMessage({ id: job.id, progress: i / frames });
  }
  await close();
  return out.finish();
}

self.onmessage = async (e: MessageEvent<TopicJob>) => {
  try { self.postMessage({ id: e.data.id, blob: await render(e.data) }); }
  catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
};
