import { msg } from "@/lib/msg";
import { env, pipeline, Tensor } from "@huggingface/transformers";
import { loadRuntime, MODEL_HOST, threads } from "./runtime";
import { mono16k, open, quietest, rms } from "./audio";
import type { Word } from "./types";

const MODEL = "onnx-community/whisper-base_timestamped";
const RATE = 16000;
const CHUNK = 28 * RATE;

export type TranscribeMessage =
  | { type: "model"; loaded: number; total: number }
  | { type: "ready"; device: string }
  | { type: "words"; words: Word[]; done: number }
  | { type: "done"; lang: string; loudness: number[] }
  | { type: "error"; message: string };

const post = (m: TranscribeMessage) => self.postMessage(m);

async function load() {
  env.allowLocalModels = false;
  env.remoteHost = MODEL_HOST;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm!;
  Object.assign(wasm, await loadRuntime("ort-wasm-simd-threaded.asyncify"));
  wasm.numThreads = threads();
  const files = new Map<string, [number, number]>();
  const progress_callback = (p: any) => {
    if (p.status !== "progress") return;
    files.set(p.file, [p.loaded, p.total]);
    let loaded = 0, total = 0;
    for (const [l, t] of files.values()) { loaded += l; total += t; }
    post({ type: "model", loaded, total });
  };
  const gpu = await (navigator as any).gpu?.requestAdapter().catch(() => null);
  if (gpu && !gpu.info?.isFallbackAdapter) {
    try {
      const asr = await pipeline("automatic-speech-recognition", MODEL, {
        device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" }, progress_callback,
      });
      return { asr, device: "webgpu" };
    } catch { /* fall through to the processor */ }
  }
  const asr = await pipeline("automatic-speech-recognition", MODEL, { device: "wasm", dtype: "q8", progress_callback });
  return { asr, device: "wasm" };
}

async function run(file: File, language: string | null) {
  const input = open(file);
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error(msg("This video has no sound, so there is no speech to find clips in."));
  if (!(await track.canDecode())) throw new Error(msg("This browser can't read the sound in this file. Try an MP4, or use Chrome."));
  const { asr, device } = await load();
  post({ type: "ready", device });

  let lang = language ?? "";
  const loudness: number[] = []; // one value a second
  let buffer = new Float32Array(CHUNK * 2);
  let filled = 0, offset = 0;

  const flush = async (size: number) => {
    const chunk = buffer.slice(0, size);
    for (let i = 0; i < size; i += RATE) loudness.push(rms(chunk, i, Math.min(size, i + RATE)));
    const base = offset / RATE;
    let words: Word[] = [];
    if (rms(chunk) > 0.002) {
      if (!lang) lang = await detect(asr, chunk);
      const out: any = await (asr as any)(chunk, { return_timestamps: "word", language: lang, task: "transcribe" });
      words = clean((out.chunks ?? []).map((c: any) => ({
        t: c.text.trim(), s: base + c.timestamp[0], e: base + (c.timestamp[1] ?? c.timestamp[0] + 0.3),
      })));
    }
    buffer.copyWithin(0, size, filled);
    filled -= size;
    offset += size;
    post({ type: "words", words, done: offset / RATE });
  };

  for await (const block of mono16k(track)) {
    if (filled + block.length > buffer.length) {
      const bigger = new Float32Array(buffer.length * 2 + block.length);
      bigger.set(buffer.subarray(0, filled));
      buffer = bigger;
    }
    buffer.set(block, filled);
    filled += block.length;
    while (filled >= CHUNK) await flush(quietest(buffer, CHUNK - 6 * RATE, CHUNK));
  }
  if (filled > RATE / 4) await flush(filled);
  input.dispose();
  post({ type: "done", lang: lang || "en", loudness });
}

/** Whisper names the language in its first generated token. */
async function detect(asr: any, chunk: Float32Array): Promise<string> {
  try {
    const { input_features } = await asr.processor(chunk);
    const config = asr.model.generation_config;
    const { logits } = await asr.model({ input_features, decoder_input_ids: startToken(asr, config.decoder_start_token_id) });
    const row = logits.data as Float32Array;
    let best = "<|en|>", top = -Infinity;
    for (const [token, id] of Object.entries(config.lang_to_id as Record<string, number>))
      if (row[id] > top) { top = row[id]; best = token; }
    return best.slice(2, -2);
  } catch {
    return "en";
  }
}

const startToken = (_: any, id: number) => new Tensor("int64", BigInt64Array.from([BigInt(id)]), [1, 1]);

/** Drops empty words and the loops Whisper falls into on music and silence. */
function clean(words: Word[]) {
  const out: Word[] = [];
  let repeats = 0;
  for (const w of words) {
    // Whisper splits "$11,000" into "$11" and ",000".
    if (out.length && /^[,.'’-]\p{L}{0,2}\d*/u.test(w.t) && w.t.length > 1 && /[\d\p{L}]$/u.test(out[out.length - 1].t)) {
      out[out.length - 1].t += w.t;
      out[out.length - 1].e = w.e;
      continue;
    }
    if (!w.t || /^[\[(♪]/.test(w.t)) continue;
    const last = out[out.length - 1];
    repeats = last && last.t.toLowerCase() === w.t.toLowerCase() ? repeats + 1 : 0;
    if (repeats > 2) continue;
    if (last && w.s < last.e) w.s = last.e;
    if (w.e <= w.s) w.e = w.s + 0.08;
    out.push(w);
  }
  return out;
}

self.onmessage = (e: MessageEvent<{ file: File; language: string | null }>) =>
  run(e.data.file, e.data.language).catch((err) => post({ type: "error", message: err?.message ?? String(err) }));
