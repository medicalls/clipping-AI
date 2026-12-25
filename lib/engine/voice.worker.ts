import * as ort from "onnxruntime-web/wasm";
import { msg } from "@/lib/msg";
import { loadRuntime, threads } from "./runtime";
import { spokenText, timing, trim, VOICE_RATE } from "./voice";
import type { Spoken, Word } from "./types";

// Supertonic 3 (Supertone, Open RAIL-M), stored as 8-bit weights in public/voice. The browser widens them back once.
export type SpeakJob = { id: string; line: string; voice: string; lang: string; speed?: number };

type Part = { parts: string[]; bytes: number; size: number; tensors: [number[], number, number, number][] };
type Name = "duration_predictor" | "text_encoder" | "vector_estimator" | "vocoder";
type Index = Record<Name, Part> & { rate: number; chunk: number; dim: number; letters: Record<string, number> };
const NAMES: Name[] = ["duration_predictor", "text_encoder", "vector_estimator", "vocoder"];
const HOME = "/voice/", STEPS = 6;
let loading: Promise<{ nets: Record<Name, ort.InferenceSession>; index: Index }> | undefined;
let report: (ratio: number) => void = () => {};
const voices = new Map<string, Promise<Float32Array>>();

const get = async (name: string) => { const r = await fetch(HOME + name).catch(() => null); if (!r?.ok) throw new Error(msg("The voice could not be downloaded. Check your connection and try again.")); return r; };

async function load() {
  Object.assign(ort.env.wasm, await loadRuntime("ort-wasm-simd-threaded"));
  ort.env.wasm.numThreads = threads();
  const index: Index = await (await get("voice.json")).json();
  const total = NAMES.reduce((n, k) => n + index[k].bytes, 0);
  let have = 0;
  const nets = {} as Record<Name, ort.InferenceSession>;
  for (const name of NAMES) { // one after the other, so a phone never holds two sets of weights
    const { parts, bytes, size, tensors } = index[name];
    const [graph, ...files] = await Promise.all([`${name}.onnx.bin`, ...parts].map(async (p, i) => {
      const r = await get(p), out: Uint8Array[] = [], reader = r.body!.getReader();
      for (let x = await reader.read(); !x.done; x = await reader.read()) { out.push(x.value); if (i) report((have += x.value.length) / total); }
      return new Uint8Array(await new Blob(out as BlobPart[]).arrayBuffer());
    }));
    const packed = new Uint8Array(bytes);
    files.reduce((at, f) => (packed.set(f, at), at + f.length), 0);
    nets[name] = await ort.InferenceSession.create(graph, { executionProviders: ["wasm"], externalData: [{ path: `${name}.data`, data: widen(packed, size, tensors) }] });
  }
  return { nets, index };
}

/** Each tensor holds one scale per channel, then its weights as bytes. */
function widen(packed: Uint8Array, size: number, tensors: Part["tensors"]) {
  const out = new Float32Array(size / 4);
  for (const [shape, axis, from, to] of tensors) {
    const n = shape.reduce((a, b) => a * b, 1), scale = new Float32Array(packed.buffer, from, shape[axis]), w = new Int8Array(packed.buffer, from + shape[axis] * 4, n);
    const inner = shape.slice(axis + 1).reduce((a, b) => a * b, 1), base = to / 4;
    for (let i = 0; i < n; i++) out[base + i] = w[i] * scale[Math.floor(i / inner) % shape[axis]];
  }
  return new Uint8Array(out.buffer);
}

const STYLE = 50 * 256;
const voice = (name: string) => {
  if (!voices.has(name)) voices.set(name, get(`${name}.bin`).then(async (r) => new Float32Array(await r.arrayBuffer())));
  return voices.get(name)!;
};
const f32 = (d: Float32Array | number[], s: number[]) => new ort.Tensor("float32", d instanceof Float32Array ? d : Float32Array.from(d), s);

async function say(text: string, lang: string, name: string, speed: number) {
  const [{ nets, index }, style] = await Promise.all([(loading ??= load()), voice(name)]).catch((e) => { loading = undefined; voices.delete(name); throw e; });
  const ids = [...`<${lang}>${text}</${lang}>`].map((c) => index.letters[c]).filter((n) => n !== undefined).map(BigInt), L = ids.length;
  const text_ids = new ort.Tensor("int64", BigInt64Array.from(ids), [1, L]), text_mask = f32(new Float32Array(L).fill(1), [1, 1, L]);
  const style_ttl = f32(style.slice(0, STYLE), [1, 50, 256]), style_dp = f32(style.slice(STYLE), [1, 8, 16]);
  const { duration } = await nets.duration_predictor.run({ text_ids, style_dp, text_mask });
  const seconds = Number(duration.data[0]) / speed;
  const { text_emb } = await nets.text_encoder.run({ text_ids, style_ttl, text_mask });
  const n = Math.max(1, Math.ceil((seconds * index.rate) / index.chunk)), latent_mask = f32(new Float32Array(n).fill(1), [1, 1, n]);
  let x = f32(noise(index.dim * n, text), [1, index.dim, n]);
  for (let s = 0; s < STEPS; s++) x = (await nets.vector_estimator.run({ noisy_latent: x, text_emb, style_ttl, latent_mask, text_mask, current_step: f32([s], [1]), total_step: f32([STEPS], [1]) })).denoised_latent as ort.TypedTensor<"float32">;
  const { wav_tts } = await nets.vocoder.run({ latent: x });
  return (wav_tts.data as Float32Array).slice(0, Math.round(seconds * index.rate));
}

/** The same line always starts from the same noise, so making a video again gives the same reading. */
function noise(n: number, seed: string) {
  let s = [...seed].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619), 2166136261) >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Float32Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.283185307 * next()));
}

async function speak({ line, voice: name, lang, speed = 1.05 }: SpeakJob): Promise<Spoken> {
  const chunks: Float32Array[] = [], words: Word[] = [];
  let at = 0;
  // One sentence at a time keeps the rhythm natural and the word timing tight.
  for (const sentence of line.match(/[^.!?؟…。]+(?:[.!?؟…。]+["'”’»)]*(?=\s|$)|[.!?؟…。]+(?!\s|$)[^.!?؟…。]*)*[.!?؟…。]*/g) ?? [line]) {
    const shown = sentence.trim();
    if (!/[\p{L}\p{N}]/u.test(shown)) continue;
    const audio = trim(await say(spokenText(shown, lang), lang, name, speed));
    words.push(...timing(shown, audio).map((w) => ({ ...w, s: w.s + at, e: w.e + at })));
    const gap = Math.round(VOICE_RATE * 0.2);
    chunks.push(audio, new Float32Array(gap));
    at += (audio.length + gap) / VOICE_RATE;
  }
  if (!chunks.length) throw new Error(msg("There are no words to read in this scene."));
  const audio = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  chunks.reduce((k, c) => (audio.set(c, k), k + c.length), 0);
  return { audio, words, seconds: audio.length / VOICE_RATE };
}

let line: Promise<unknown> = Promise.resolve(); // one at a time: the model can't run twice at once
self.onmessage = (e: MessageEvent<SpeakJob>) => {
  line = line.then(async () => {
    report = (progress) => self.postMessage({ id: e.data.id, progress });
    try { const r = await speak(e.data); (self as any).postMessage({ id: e.data.id, ...r }, [r.audio.buffer]); }
    catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
  });
};
