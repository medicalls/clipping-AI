import { msg } from "@/lib/msg";
import { CanvasSink } from "mediabunny";
import { open } from "./audio";
import { drawBackdrop } from "./backdrop";
import { beatsOf, captionGroups, drawCard, drawFrame, loadFonts, SIZES, type Ctx } from "./draw";
import { FPS, level, openOutput } from "./encode";
import { addMusic, type Music } from "./music";
import { drawSticker, drawStudio } from "./shelf";
import { CARD_SECONDS } from "./timeline";
import type { Aspect, CaptionStyle, Card, Clip, Look, Spoken } from "./types";
import { VOICE_RATE as RATE } from "./voice";

/** `cutout` pictures float on a colored set; others fill the frame. `sticker` is a short line such as a price. */
export type TopicScene = Spoken & { picture?: Blob; cutout?: boolean; sticker?: string };
export type TopicJob = { id: string; scenes: TopicScene[]; title: string; headline?: string; captions: CaptionStyle; accent: string; aspect: Aspect; watermark: boolean; logo?: string; music?: Music; look?: Look; card?: Card; label?: string };
let fonts: Promise<void> | undefined;

async function render(job: TopicJob) {
  await (fonts ??= loadFonts((self as any).fonts));
  const [W, H] = SIZES[job.aspect];
  const starts: number[] = [];
  let length = 0;
  for (const s of job.scenes) { starts.push(length); length += s.seconds; }
  length += job.card ? 0.1 : 0.35;
  const ending = job.card ? CARD_SECONDS : 0;
  const audio = new Float32Array(Math.ceil((length + ending) * RATE));
  job.scenes.forEach((s, i) => audio.set(s.audio.subarray(0, audio.length - Math.round(starts[i] * RATE)), Math.round(starts[i] * RATE)));
  level([audio]);
  const words = job.scenes.flatMap((s, i) => s.words.map((w) => ({ ...w, s: w.s + starts[i], e: w.e + starts[i] })));
  // Voice loudness per frame, rounded off so the mouth moves like a mouth and not like a meter.
  const loud = Array.from({ length: Math.ceil(length * FPS) }, (_, i) => { let sum = 0; const a = Math.round((i / FPS) * RATE); for (let j = a; j < a + RATE / FPS && j < audio.length; j++) sum += audio[j] ** 2; return Math.min(1, Math.sqrt(sum / (RATE / FPS)) * 5); });
  for (let i = 1; i < loud.length; i++) loud[i] = Math.max(loud[i], loud[i - 1] * 0.72) * 0.6 + loud[i - 1] * 0.4;

  addMusic(audio, RATE, job.music ?? "none"); // after measuring the voice, so the mouth ignores the beat

  const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext("2d", { alpha: false })!;
  const picture = new OffscreenCanvas(W, H), pen = picture.getContext("2d", { alpha: false })!;
  pen.imageSmoothingQuality = "high";
  const clip = { id: "topic", start: 0, end: length, headline: job.headline ?? "", look: job.look, layout: "follow", aspect: job.aspect, captions: job.captions, captionY: H > W ? 0.24 : 0.2, accent: job.accent, tighten: false, title: job.title, reasons: [], score: 0 } as Clip;
  const scene = { clip, plan: { layout: "follow" as const, people: [] }, groups: captionGroups(words, job.captions), beats: beatsOf(words), watermark: job.watermark, logo: job.logo ? await createImageBitmap(await (await fetch(job.logo)).blob()) : undefined };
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
        if (!track || !(await track.canDecode())) throw new Error(msg("This browser can't read the video in scene {now}. Choose another picture for it.", { now: now + 1 }));
        const seconds = await track.computeDuration(), k = Math.min(1, 1440 / Math.min(track.displayWidth, track.displayHeight));
        const n = Math.ceil((now + 1 < starts.length ? starts[now + 1] : length) * FPS) - i;
        moving = new CanvasSink(track, { width: Math.round(track.displayWidth * k), height: Math.round(track.displayHeight * k), fit: "fill", poolSize: 2 })
          .canvasesAtTimestamps(Array.from({ length: n + 1 }, (_, j) => (j / FPS) % Math.max(0.1, seconds - 0.05))) as AsyncGenerator<any>;
      }
    }
    const age = t - starts[at], span = job.scenes[at].seconds;
    if (moving) { const { value } = await moving.next(); if (value) shown = value.canvas; }
    const src = still ?? shown;
    if (still && job.scenes[at].cutout) drawStudio(pen, W, H, at, age, span, still, job.accent);
    else if (src) {
      // Every still moves in one of four ways, with a quick push at the cut.
      const go = age / span, ease = go * go * (3 - 2 * go), push = 0.1 * (1 - Math.min(1, age / 0.22)) ** 2, way = at % 4;
      const zoom = still ? [1.04 + 0.12 * ease, 1.16 - 0.12 * ease, 1.14, 1.14][way] + push : 1 + push, k = Math.max(W / src.width, H / src.height) * zoom, w = src.width * k, h = src.height * k;
      const pan = still && way > 1 ? (way === 2 ? 1 - 2 * ease : 2 * ease - 1) * 0.8 : 0;
      pen.drawImage(src, (W - w) / 2 + (w > h * (W / H) * 1.02 || way === 2 ? pan * (w - W) / 2 : 0), (H - h) / 2 + (way === 3 ? pan * (h - H) / 2 : 0), w, h);
    } else drawBackdrop(pen, W, H, at, age, loud[i]);
    clip.captionY = src && H > W ? 0.68 : H > W ? 0.24 : 0.2;
    drawFrame(ctx, picture, W, H, t, t, scene);
    if (job.scenes[at].sticker) drawSticker(ctx, W, H, age, job.scenes[at].sticker!, job.accent);
    if (job.label) drawLabel(ctx, W, H, job.label);
    if (i % FPS === 0) await out.addAudio([audio.slice(i * (RATE / FPS), i * (RATE / FPS) + RATE)], RATE, i / FPS);
    await out.video.add(t, 1 / FPS);
    if (i % 10 === 0) self.postMessage({ id: job.id, progress: i / frames });
  }
  await close();
  const cardPicture = job.card?.picture ? await createImageBitmap(await (await fetch(job.card.picture)).blob()) : undefined;
  for (let i = 0; i < Math.round(ending * FPS); i++) {
    const n = frames + i;
    drawCard(ctx, W, H, i / FPS, job.card!, job.accent, cardPicture, scene.logo, job.watermark);
    if (n % FPS === 0) await out.addAudio([audio.slice(n * (RATE / FPS), n * (RATE / FPS) + RATE)], RATE, n / FPS);
    await out.video.add(n / FPS, 1 / FPS);
  }
  return out.finish();
}

/** Says that pictures or people were made with AI, small but readable. */
function drawLabel(ctx: Ctx, W: number, H: number, text: string) {
  const u = Math.min(W, H) / 1080;
  ctx.save(); ctx.font = `600 ${26 * u}px "Onest","Readex Pro",sans-serif`; ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 8 * u; ctx.fillStyle = "#FFF7FA";
  ctx.fillText(text, W * 0.955, H * (H > W ? 0.047 : 0.05)); ctx.restore();
}

self.onmessage = async (e: MessageEvent<TopicJob>) => {
  try { self.postMessage({ id: e.data.id, blob: await render(e.data) }); }
  catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
};
