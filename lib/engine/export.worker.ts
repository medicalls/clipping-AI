import { msg } from "@/lib/msg";
import { AudioSampleSink, CanvasSink } from "mediabunny";
import { open } from "./audio";
import { FPS, level, openOutput } from "./encode";
import { beatsOf, captionGroups, drawCard, drawFrame, loadFonts, sceneWords, SIZES } from "./draw";
import { CARD_SECONDS, lengthOf, spansOf, toOut, toSource } from "./timeline";
import type { Plan } from "./reframe";
import type { Clip, Span, Word } from "./types";
import { VOICE_RATE } from "./voice";

export type ExportJob = { id: string; file: File; clip: Clip; plan: Plan | null; words: Word[]; watermark: boolean; logo?: string };
let fonts: Promise<void> | undefined;

async function render(job: ExportJob): Promise<Blob> {
  const { clip, words } = job;
  await (fonts ??= loadFonts((self as any).fonts));
  const input = open(job.file);
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new Error(msg("This browser can't read the picture in this file. Try an MP4 (H.264), or use Chrome."));
  const spans = spansOf(clip, words), length = lengthOf(spans), dub = clip.dub?.made;
  const audio = await input.getPrimaryAudioTrack();
  const own = audio && !(dub && !clip.dub!.under) ? await collect(audio, spans) : null;
  const rate = dub ? VOICE_RATE : (audio?.sampleRate ?? 0);
  const planes = dub ? mix(dub.audio, own, audio?.sampleRate ?? VOICE_RATE, clip.dub!.under) : own;
  const [W, H] = SIZES[clip.aspect];
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const out = await openOutput(canvas, planes ? { rate, channels: planes.length } : null);
  const picture = async (url?: string) => (url ? createImageBitmap(await (await fetch(url)).blob()) : undefined);
  const said = sceneWords(clip, words, spans, (t) => toOut(spans, t));
  const scene = { clip, plan: job.plan, groups: captionGroups(said, clip.captions), beats: beatsOf(said), watermark: job.watermark, logo: await picture(job.logo) };
  const cardPicture = await picture(clip.card?.picture);

  const total = Math.floor(length * FPS), ending = clip.card ? Math.round(CARD_SECONDS * FPS) : 0;
  const times = Array.from({ length: total }, (_, i) => toSource(spans, i / FPS));
  const { displayWidth: sw, displayHeight: sh } = track;
  // 4K sources are decoded at 1440p at most: more detail than a phone clip shows, at a fraction of the memory.
  const k = Math.min(1, 1440 / Math.min(sw, sh));
  const sink = new CanvasSink(track, { width: Math.round(sw * k), height: Math.round(sh * k), fit: "fill", poolSize: 2 });
  let i = 0, sent = 0;
  const perBlock = rate; // one second of sound at a time, kept level with the picture
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (frame) drawFrame(ctx, frame.canvas, frame.canvas.width, frame.canvas.height, times[i], i / FPS, scene);
    if (planes && i % FPS === 0 && sent < planes[0].length) {
      await out.addAudio(planes.map((p) => p.slice(sent, sent + perBlock)), rate, sent / rate);
      sent += perBlock;
    }
    await out.video.add(i / FPS, 1 / FPS);
    i++;
    if (i % 10 === 0) self.postMessage({ id: job.id, progress: i / total });
  }
  while (planes && sent < planes[0].length) {
    await out.addAudio(planes.map((p) => p.slice(sent, sent + perBlock)), rate, sent / rate);
    sent += perBlock;
  }
  for (let k = 0; k < ending; k++) {
    drawCard(ctx, W, H, k / FPS, clip.card!, clip.accent, cardPicture, scene.logo, job.watermark);
    await out.video.add((total + k) / FPS, 1 / FPS);
  }
  const blob = await out.finish();
  input.dispose();
  return blob;
}

/** Lays the new voice over the original sound, which is kept quiet underneath or left out. */
function mix(voice: Int16Array, own: Float32Array[] | null, ownRate: number, under: number) {
  const out = Float32Array.from(voice, (v) => v / 32768);
  level([out]);
  if (own) for (let i = 0; i < out.length; i++) { const k = Math.floor((i / VOICE_RATE) * ownRate); out[i] += own.reduce((n, p) => n + (p[k] ?? 0), 0) / own.length * under; }
  return [out];
}

/** Joins the kept parts, with 6 ms fades so jump cuts don't click. */
async function collect(track: any, spans: Span[]) {
  const rate: number = track.sampleRate, channels = Math.min(2, track.numberOfChannels);
  const out = Array.from({ length: channels }, () => new Float32Array(Math.floor(lengthOf(spans) * rate)));
  const sink = new AudioSampleSink(track);
  for (const { s0, s1, o0 } of spans) {
    const from = Math.round(o0 * rate), n = Math.min(out[0].length - from, Math.round((s1 - s0) * rate));
    for await (const s of sink.samples(s0, s1)) {
      const at = Math.round((s.timestamp - s0) * rate);
      const plane = new Float32Array(s.numberOfFrames);
      for (let c = 0; c < channels; c++) {
        s.copyTo(plane, { planeIndex: c, format: "f32-planar" });
        for (let i = Math.max(0, -at); i < plane.length && at + i < n; i++) out[c][from + at + i] = plane[i];
      }
      s.close();
    }
    const fade = Math.min(Math.round(rate * 0.006), n >> 1);
    for (const p of out) for (let i = 0; i < fade; i++) { p[from + i] *= i / fade; p[from + n - 1 - i] *= i / fade; }
  }
  level(out);
  return out;
}

self.onmessage = async (e: MessageEvent<ExportJob>) => {
  try { self.postMessage({ id: e.data.id, blob: await render(e.data) }); }
  catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
};
