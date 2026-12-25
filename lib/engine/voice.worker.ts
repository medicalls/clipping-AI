import { AutoTokenizer, env, StyleTextToSpeech2Model, Tensor } from "@huggingface/transformers";
import { loadRuntime, MODEL_HOST, threads } from "./runtime";
import { pronounce, readDictionary, type Dictionary } from "./pronounce";
import type { Word } from "./types";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const VOICE_RATE = 24000;
export type SpeakJob = { id: string; line: string; voice: string };
export type Spoken = { audio: Float32Array; words: Word[]; seconds: number };

type Loaded = { model: any; tokenizer: any; dict: Dictionary };
let loading: Promise<Loaded> | undefined;
let report: (ratio: number) => void = () => {};
const voices = new Map<string, Promise<Float32Array>>();

async function load(): Promise<Loaded> {
  env.allowLocalModels = false;
  env.remoteHost = MODEL_HOST;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm!;
  Object.assign(wasm, await loadRuntime("ort-wasm-simd-threaded.asyncify"));
  wasm.numThreads = threads();
  const progress_callback = (p: any) => { if (p.status === "progress" && p.file.endsWith(".onnx") && p.total) report(p.loaded / p.total); };
  const [model, tokenizer, dict] = await Promise.all([
    StyleTextToSpeech2Model.from_pretrained(MODEL, { dtype: "q8", device: "wasm", progress_callback }),
    AutoTokenizer.from_pretrained(MODEL),
    fetch("/voice/en.bin").then((r) => new Response(r.body!.pipeThrough(new DecompressionStream("gzip"))).text()).then(readDictionary),
  ]);
  return { model, tokenizer, dict };
}
const voice = (name: string) => {
  if (!voices.has(name)) voices.set(name, fetch(`${MODEL_HOST}${MODEL}/resolve/main/voices/${name}.bin`).then(async (r) => { if (!r.ok) throw new Error("The voice could not be downloaded. Check your connection and try again."); return new Float32Array(await r.arrayBuffer()); }));
  return voices.get(name)!;
};

async function speak({ line, voice: name }: SpeakJob): Promise<Spoken> {
  const [{ model, tokenizer, dict }, style] = await Promise.all([(loading ??= load()), voice(name)]).catch((e) => { loading = undefined; voices.delete(name); throw e; });
  const chunks: Float32Array[] = [], words: Word[] = [];
  let at = 0;
  // The voice reads one sentence at a time, which keeps its rhythm natural and the word timing tight.
  for (const sentence of line.match(/[^.!?…]+(?:[.!?…]+["'”’)]*(?=\s|$)|[.!?…]+(?!\s|$)[^.!?…]*)*[.!?…]*/g) ?? [line]) {
    const said = pronounce(sentence, dict);
    if (!said.length) continue;
    const { input_ids } = tokenizer(said.map((w) => w.sounds).join(" ").slice(0, 500), { truncation: true });
    const n = Math.min(509, Math.max(0, input_ids.dims.at(-1) - 2));
    const { waveform } = await model({ input_ids, style: new Tensor("float32", style.slice(n * 256, (n + 1) * 256), [1, 256]), speed: new Tensor("float32", new Float32Array([1.05]), [1]) });
    const audio = trim(waveform.data as Float32Array);
    words.push(...timing(said, audio).map((w) => ({ ...w, s: w.s + at, e: w.e + at })));
    const gap = Math.round(VOICE_RATE * 0.22);
    chunks.push(audio, new Float32Array(gap));
    at += (audio.length + gap) / VOICE_RATE;
  }
  if (!chunks.length) throw new Error("There are no words to read in this scene.");
  const audio = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let k = 0;
  for (const c of chunks) { audio.set(c, k); k += c.length; }
  return { audio, words, seconds: audio.length / VOICE_RATE };
}

function trim(a: Float32Array) {
  let s = 0, e = a.length;
  while (s < e && Math.abs(a[s]) < 0.008) s++;
  while (e > s && Math.abs(a[e - 1]) < 0.008) e--;
  return a.slice(Math.max(0, s - 480), Math.min(a.length, e + 1200));
}

/** Shares the sound between the words by how long each takes to say, after setting the real pauses aside. */
export function timing(said: { word: string; sounds: string }[], audio: Float32Array) {
  const step = Math.round(VOICE_RATE * 0.01), quiet: boolean[] = [];
  for (let i = 0; i < audio.length; i += step) { let p = 0; for (let j = i; j < Math.min(audio.length, i + step); j++) p = Math.max(p, Math.abs(audio[j])); quiet.push(p < 0.02); }
  const pauses: [number, number][] = [];
  for (let i = 0; i < quiet.length; i++) if (quiet[i]) { let j = i; while (j < quiet.length && quiet[j]) j++; if (j - i >= 9 && i > 5 && j < quiet.length - 5) pauses.push([i * 0.01, j * 0.01]); i = j; }
  const weight = (s: string) => [...s].reduce((n, c) => n + (/[ˈˌ ,;:.!?…]/.test(c) ? 0 : /[AIOWY]/.test(c) ? 1.7 : /[iuæɑɔəɛɜɪʊʌ]/.test(c) ? 1.25 : 1), 0.4);
  // Split at written pauses; when the voice paused as often as the text asks, pin each part between two real pauses.
  const parts: { word: string; sounds: string }[][] = [[]];
  said.forEach((w, i) => { parts.at(-1)!.push(w); if (/[,;:]$/.test(w.sounds) && i < said.length - 1) parts.push([]); });
  const longest = [...pauses].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, parts.length - 1).sort((a, b) => a[0] - b[0]);
  const total = audio.length / VOICE_RATE, pinned = longest.length === parts.length - 1;
  const groups = pinned ? parts : [said];
  return groups.flatMap((g, i) => {
    const from = pinned && i ? longest[i - 1][1] : 0.02, to = pinned && i < longest.length ? longest[i][0] : total - 0.05;
    const sum = g.reduce((n, w) => n + weight(w.sounds), 0);
    let t = from;
    return g.map((w) => { const d = ((to - from) * weight(w.sounds)) / sum, out = { t: w.word, s: t, e: t + d }; t += d; return out; });
  });
}

let line: Promise<unknown> = Promise.resolve(); // one at a time: the model can't run twice at once
self.onmessage = (e: MessageEvent<SpeakJob>) => {
  line = line.then(async () => {
    report = (progress) => self.postMessage({ id: e.data.id, progress });
    try { const r = await speak(e.data); (self as any).postMessage({ id: e.data.id, ...r }, [r.audio.buffer]); }
    catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
  });
};
