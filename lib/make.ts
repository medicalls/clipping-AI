"use client";
import { probe, renderTopic, speak } from "./engine";
import type { Music } from "./engine/music";
import type { TopicScene } from "./engine/topic.worker";
import type { Aspect, CaptionStyle, Card, Look, Spoken } from "./engine/types";
import { msg } from "./msg";

export type MakeScene = { say: string; picture?: Blob; cutout?: boolean; sticker?: string };
export type MakeOptions = { lang: string; voice: string; title: string; headline?: string; captions: CaptionStyle; accent: string; aspect: Aspect; watermark: boolean; logo?: string; music?: Music; look?: Look; card?: Card; label?: string; max?: number };
const read = new Map<string, Promise<Spoken>>(); // lines already read, so a second version is quick

/** Reads every line, then draws the finished video. `on` hears a message key and how far along it is. */
export async function makeVideo(list: MakeScene[], o: MakeOptions, on: (label: string, ratio: number) => void, stopped: () => boolean): Promise<Blob | null> {
  const said: Spoken[] = [];
  for (let i = 0; i < list.length; i++) {
    const key = `${o.lang}|${o.voice}|${list[i].say}`;
    on(i ? msg("Reading scene {n} of {all}", { n: i + 1, all: list.length }) : msg("Warming up the voice"), (i / list.length) * 0.6);
    if (!read.has(key)) read.set(key, speak({ line: list[i].say, voice: o.voice, lang: o.lang }, (r) => on(msg("Downloading the voices, once"), r * 0.1)).catch((e) => { read.delete(key); throw e; }));
    said.push(await read.get(key)!);
    if (stopped()) return null;
  }
  if (read.size > 200) read.clear();
  const seconds = said.reduce((n, s) => n + s.seconds, 0), max = o.max ?? 330;
  if (seconds > max) throw new Error(msg("This runs {n} seconds over. Shorten the text to stay under {max} minutes.", { n: Math.round(seconds - max), max: Math.round((max / 60) * 10) / 10 }));
  const { blob } = await renderTopic({ ...o, scenes: said.map((s, i): TopicScene => ({ ...s, picture: list[i].picture, cutout: list[i].cutout, sticker: list[i].sticker })) }, (r) => on(msg("Drawing the video"), 0.6 + r * 0.4));
  return stopped() ? null : blob;
}

/** Fails early on a file this browser can't read, instead of at the end of a render. */
export async function readable(f: Blob) {
  try { if (f.type.startsWith("image/")) (await createImageBitmap(f)).close(); else await probe(f as File); } catch { throw new Error(msg("This browser can’t read that file. Use a JPG, PNG or MP4.")); }
}
export async function shrinkPhoto(f: Blob, max: number, type = "image/webp") {
  const img = await createImageBitmap(f), k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); img.close();
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error(msg("This image couldn’t be read.")))), type, 0.86));
}
export const dataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
