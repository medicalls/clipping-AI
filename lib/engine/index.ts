import { msg } from "@/lib/msg";
import type { Clip, FaceSample, SourceInfo, Spoken, Transcript, Word } from "./types";
import type { TranscribeMessage } from "./transcribe.worker";
import type { Plan } from "./reframe";
import { open } from "./audio";

import type { SpeakJob } from "./voice.worker";
import type { TopicJob } from "./topic.worker";
export async function probe(file: File): Promise<SourceInfo> {
  const input = open(file);
  try {
    if (!(await input.canRead())) throw new Error(msg("This file isn't a video Loudcut can read. Use an MP4, MOV, WebM or MKV file."));
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error(msg("This file has no picture. Choose a video file."));
    if (!(await video.canDecode())) throw new Error(msg("This browser can't play this video's format. Try Chrome or Safari, or save the file as an H.264 MP4."));
    const audio = await input.getPrimaryAudioTrack();
    return { width: video.displayWidth, height: video.displayHeight, duration: await input.computeDuration(), fps: 30, hasAudio: !!audio };
  } finally { input.dispose(); }
}

export type Progress = { stage: "model"; ratio: number } | { stage: "listening"; ratio: number; words: Word[] };

export function transcribe(file: File, duration: number, language: string | null, onProgress: (p: Progress) => void, signal: AbortSignal): Promise<Transcript> {
  const worker = new Worker(new URL("./transcribe.worker.ts", import.meta.url), { type: "module" });
  return new Promise<Transcript>((resolve, reject) => {
    const words: Word[] = [];
    signal.addEventListener("abort", () => reject(new DOMException("Stopped", "AbortError")));
    worker.onerror = (e) => reject(new Error(e.message || msg("The speech reader stopped. Reload the page and try again.")));
    worker.onmessage = ({ data }: MessageEvent<TranscribeMessage>) => {
      if (data.type === "model") onProgress({ stage: "model", ratio: data.total ? data.loaded / data.total : 0 });
      if (data.type === "ready") onProgress({ stage: "listening", ratio: 0, words });
      if (data.type === "words") { words.push(...data.words); onProgress({ stage: "listening", ratio: Math.min(1, data.done / duration), words: [...words] }); }
      if (data.type === "error") reject(new Error(data.message));
      if (data.type === "done") resolve({ lang: data.lang, loudness: data.loudness, words, duration });
    };
    worker.postMessage({ file, language });
  }).finally(() => worker.terminate());
}

/** One long-lived worker that answers by id. */
function service<Job extends { id: string }, Reply>(make: () => Worker) {
  let worker: Worker | undefined;
  const waiting = new Map<string, { resolve: (r: Reply) => void; reject: (e: Error) => void; progress?: (n: number) => void }>();
  return (job: Omit<Job, "id">, progress?: (n: number) => void) => {
    if (!worker) {
      worker = make();
      worker.onmessage = ({ data }) => {
        const w = waiting.get(data.id);
        if (!w) return;
        if (data.progress !== undefined) return w.progress?.(data.progress);
        waiting.delete(data.id);
        data.error ? w.reject(new Error(data.error)) : w.resolve(data);
      };
      worker.onerror = (e) => {
        for (const w of waiting.values()) w.reject(new Error(e.message || msg("The video engine stopped. Reload the page and try again.")));
        waiting.clear();
        worker = undefined;
      };
    }
    const id = crypto.randomUUID();
    return new Promise<Reply>((resolve, reject) => { waiting.set(id, { resolve, reject, progress }); worker!.postMessage({ ...job, id }); });
  };
}

export const scanFaces = service<{ id: string; file: File; start: number; end: number }, { samples: FaceSample[] }>(
  () => new Worker(new URL("./faces.worker.ts", import.meta.url), { type: "module" }));

export const exportClip = service<{ id: string; file: File; clip: Clip; plan: Plan | null; words: Word[]; watermark: boolean; logo?: string }, { blob: Blob }>(
  () => new Worker(new URL("./export.worker.ts", import.meta.url), { type: "module" }));

export const speak = service<SpeakJob, Spoken>(() => new Worker(new URL("./voice.worker.ts", import.meta.url), { type: "module" }));
export const renderTopic = service<TopicJob, { blob: Blob }>(() => new Worker(new URL("./topic.worker.ts", import.meta.url), { type: "module" }));
export const cutOut = service<{ id: string; file: Blob }, { cutout: Blob; share: number }>(() => new Worker(new URL("./cutout.worker.ts", import.meta.url), { type: "module" }));
