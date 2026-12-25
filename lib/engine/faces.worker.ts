import * as ort from "onnxruntime-web/wasm";
import { CanvasSink } from "mediabunny";
import { open } from "./audio";
import { loadRuntime, threads } from "./runtime";
import { decode, SIZE } from "./yunet";
import type { FaceSample } from "./types";

const STEP = 0.3; // seconds between looks
let session: Promise<ort.InferenceSession> | undefined;

const load = () => (session ??= (async () => {
  Object.assign(ort.env.wasm, await loadRuntime("ort-wasm-simd-threaded"));
  ort.env.wasm.numThreads = Math.min(4, threads());
  return ort.InferenceSession.create("/models/yunet.onnx", { executionProviders: ["wasm"] });
})());

async function scan(file: File, start: number, end: number): Promise<FaceSample[]> {
  const net = await load();
  const input = open(file);
  const track = (await input.getPrimaryVideoTrack())!;
  const sink = new CanvasSink(track, { width: SIZE, height: SIZE, fit: "contain", poolSize: 1 });
  const scale = Math.min(SIZE / track.displayWidth, SIZE / track.displayHeight);
  const w = track.displayWidth * scale, h = track.displayHeight * scale, left = (SIZE - w) / 2, top = (SIZE - h) / 2;
  const times: number[] = [];
  for (let t = start; t < end; t += STEP) times.push(t);
  const samples: FaceSample[] = [];
  const tensor = new Float32Array(3 * SIZE * SIZE);
  let before: Uint8Array | undefined, i = 0;
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    const t = times[i++];
    if (!frame) continue;
    const ctx = frame.canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    const n = SIZE * SIZE;
    for (let p = 0; p < n; p++) { tensor[p] = data[p * 4 + 2]; tensor[n + p] = data[p * 4 + 1]; tensor[2 * n + p] = data[p * 4]; }
    const out = await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", tensor, [1, 3, SIZE, SIZE]) });
    const small = new Uint8Array(1600);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++)
      small[y * 40 + x] = data[(Math.floor(top + (y / 40) * h) * SIZE + Math.floor(left + (x / 40) * w)) * 4 + 1];
    const change = before ? small.reduce((a, v, k) => a + Math.abs(v - before![k]), 0) / 1600 : 0;
    before = small;
    samples.push({
      t, cut: change > 34,
      faces: decode(out as any).map((f) => ({ x: (f.x - left) / w, y: (f.y - top) / h, w: f.w / w, h: f.h / h, score: f.score })),
    });
  }
  input.dispose();
  return samples;
}

self.onmessage = async (e: MessageEvent<{ id: string; file: File; start: number; end: number }>) => {
  const { id, file, start, end } = e.data;
  try { self.postMessage({ id, samples: await scan(file, start, end) }); }
  catch (err: any) { self.postMessage({ id, error: err?.message ?? String(err) }); }
};
