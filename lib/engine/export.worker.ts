import { AudioSampleSink, CanvasSink } from "mediabunny";
import { open } from "./audio";
import { FPS, level, openOutput } from "./encode";
import { captionGroups, drawFrame, loadFonts, SIZES } from "./draw";
import { keepRanges, lengthOf } from "./moments";
import type { Plan } from "./reframe";
import type { Clip, Word } from "./types";

export type ExportJob = { id: string; file: File; clip: Clip; plan: Plan | null; words: Word[]; watermark: boolean; logo?: string };
let fonts: Promise<void> | undefined;

async function render(job: ExportJob): Promise<Blob> {
  const { clip, words } = job;
  await (fonts ??= loadFonts((self as any).fonts));
  const input = open(job.file);
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new Error("This browser can't read the picture in this file. Try an MP4 (H.264), or use Chrome.");
  const ranges = keepRanges(words, clip.start, clip.end, clip.tighten);
  const audio = await input.getPrimaryAudioTrack();
  const planes = audio ? await collect(audio, ranges) : null;
  const [W, H] = SIZES[clip.aspect];
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const out = await openOutput(canvas, planes && audio ? { rate: audio.sampleRate, channels: planes.length } : null);
  const scene = { clip, plan: job.plan, groups: captionGroups(words, clip.captions, clip.start, clip.end), watermark: job.watermark, logo: job.logo ? await createImageBitmap(await (await fetch(job.logo)).blob()) : undefined };

  const total = Math.floor(lengthOf(ranges) * FPS);
  const times: number[] = [];
  for (let i = 0, r = 0, base = 0; i < total; i++) {
    const t = i / FPS;
    while (t - base >= ranges[r][1] - ranges[r][0] && r < ranges.length - 1) { base += ranges[r][1] - ranges[r][0]; r++; }
    times.push(ranges[r][0] + t - base);
  }
  const { displayWidth: sw, displayHeight: sh } = track;
  // 4K sources are decoded at 1440p at most: more detail than a phone clip shows, at a fraction of the memory.
  const k = Math.min(1, 1440 / Math.min(sw, sh));
  const sink = new CanvasSink(track, { width: Math.round(sw * k), height: Math.round(sh * k), fit: "fill", poolSize: 2 });
  let i = 0, sent = 0;
  const perBlock = audio?.sampleRate ?? 0; // one second of sound at a time, kept level with the picture
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (frame) drawFrame(ctx, frame.canvas, frame.canvas.width, frame.canvas.height, times[i], i / FPS, scene);
    if (planes && i % FPS === 0 && sent < planes[0].length) {
      await out.addAudio(planes.map((p) => p.slice(sent, sent + perBlock)), audio!.sampleRate, sent / audio!.sampleRate);
      sent += perBlock;
    }
    await out.video.add(i / FPS, 1 / FPS);
    i++;
    if (i % 10 === 0) self.postMessage({ id: job.id, progress: i / total });
  }
  while (planes && sent < planes[0].length) {
    await out.addAudio(planes.map((p) => p.slice(sent, sent + perBlock)), audio!.sampleRate, sent / audio!.sampleRate);
    sent += perBlock;
  }
  const blob = await out.finish();
  input.dispose();
  return blob;
}

/** Joins the kept ranges, with 6 ms fades so jump cuts don't click. */
async function collect(track: any, ranges: [number, number][]) {
  const rate: number = track.sampleRate, channels = Math.min(2, track.numberOfChannels);
  const total = Math.floor(lengthOf(ranges) * rate);
  const out = Array.from({ length: channels }, () => new Float32Array(total));
  const sink = new AudioSampleSink(track);
  let written = 0;
  for (const [a, b] of ranges) {
    const n = Math.min(total - written, Math.round((b - a) * rate));
    for await (const s of sink.samples(a, b)) {
      const at = Math.round((s.timestamp - a) * rate);
      const plane = new Float32Array(s.numberOfFrames);
      for (let c = 0; c < channels; c++) {
        s.copyTo(plane, { planeIndex: c, format: "f32-planar" });
        for (let i = Math.max(0, -at); i < plane.length && at + i < n; i++) out[c][written + at + i] = plane[i];
      }
      s.close();
    }
    const fade = Math.min(Math.round(rate * 0.006), n >> 1);
    for (const p of out) for (let i = 0; i < fade; i++) { p[written + i] *= i / fade; p[written + n - 1 - i] *= i / fade; }
    written += n;
  }
  level(out);
  return out;
}

self.onmessage = async (e: MessageEvent<ExportJob>) => {
  try { self.postMessage({ id: e.data.id, blob: await render(e.data) }); }
  catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
};
