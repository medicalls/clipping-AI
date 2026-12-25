import { keepRanges, sentences } from "./moments";
import { VOICE_RATE } from "./voice";
import type { Clip, Dub, DubLine, Span, Spoken, Word } from "./types";

export const CARD_SECONDS = 2.6;

/** Which source second plays at which second of the finished clip. */
export function spansOf(clip: Clip, words: Word[]): Span[] {
  if (clip.dub?.made) return clip.dub.made.spans;
  let at = 0;
  return keepRanges(words, clip.start, clip.end, clip.tighten).map(([s0, s1]) => ({ s0, s1, o0: at, o1: (at += s1 - s0) }));
}
export const lengthOf = (spans: Span[]) => spans.at(-1)?.o1 ?? 0;
export function toSource(spans: Span[], out: number) {
  const s = spans.find((x) => out < x.o1) ?? spans.at(-1)!;
  return Math.min(s.s1, Math.max(s.s0, s.s0 + ((out - s.o0) * (s.s1 - s.s0)) / Math.max(1e-6, s.o1 - s.o0)));
}
export function toOut(spans: Span[], src: number) {
  for (const s of spans) { if (src < s.s0) return s.o0; if (src < s.s1) return s.o0 + ((src - s.s0) * (s.o1 - s.o0)) / (s.s1 - s.s0); }
  return lengthOf(spans);
}
export const rateAt = (spans: Span[], src: number) => { const s = spans.find((x) => src >= x.s0 - 0.01 && src < x.s1); return s ? (s.s1 - s.s0) / Math.max(1e-6, s.o1 - s.o0) : 1; };

/** The spoken words of a clip as lines a voice can read, long sentences split where the speaker breathes. */
export function linesOf(words: Word[], clip: Clip): DubLine[] {
  const inside = words.filter((w) => w.s >= clip.start - 0.05 && (w.s + w.e) / 2 < clip.end);
  return sentences(inside).map((s) => ({ s: s.s, e: s.e, from: s.text, say: "" }));
}

export const dubKey = (clip: Clip, dub: Dub) => JSON.stringify([clip.start, clip.end, clip.tighten, dub.lang, dub.voice, dub.second, dub.lines.map((l) => [l.say, !!dub.second && l.other])]);

/**
 * Lays each spoken line over the picture it belongs to. A line that needs more room slows its picture a little;
 * one that needs less lets the leftover silence be cut, so lips and words start together on every sentence.
 */
export function fit(clip: Clip, words: Word[], lines: DubLine[], said: (Spoken | null)[]): { audio: Int16Array; words: Word[]; spans: Span[] } {
  const ranges = keepRanges(words, clip.start, clip.end, clip.tighten);
  const spans: Span[] = [], out: Word[] = [], pieces: { at: number; audio: Float32Array }[] = [];
  let at = 0;
  lines.forEach((line, i) => {
    const from = i ? line.s - 0.08 : clip.start, to = i + 1 < lines.length ? lines[i + 1].s - 0.08 : clip.end;
    let part = ranges.map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as [number, number]).filter(([a, b]) => b - a > 0.04);
    if (!part.length) part = [[from, Math.max(from + 0.1, to)]];
    const voice = said[i], have = part.reduce((n, [a, b]) => n + b - a, 0), need = voice ? voice.seconds + 0.05 : 0;
    const lead = i ? 0 : Math.max(0, Math.min(0.4, line.s - clip.start - 0.1)); // breath before the first word
    if (clip.tighten && voice && have > need + lead + 0.25) { // cut the picture where the new words are already over
      let left = need + lead + 0.2; const short: typeof part = [];
      for (const [a, b] of part) { if (left <= 0.04) break; short.push([a, Math.min(b, a + left)]); left -= b - a; }
      part = short;
    }
    const length = part.reduce((n, [a, b]) => n + b - a, 0), stretch = Math.max(1, (need + lead) / Math.max(0.05, length));
    if (voice) { pieces.push({ at: at + lead, audio: voice.audio }); out.push(...voice.words.map((w) => ({ t: w.t, s: w.s + at + lead, e: w.e + at + lead }))); }
    for (const [s0, s1] of part) { const o0 = at; at += (s1 - s0) * stretch; spans.push({ s0, s1, o0, o1: at }); }
  });
  const audio = new Int16Array(Math.ceil(at * VOICE_RATE));
  for (const p of pieces) { const k = Math.round(p.at * VOICE_RATE); for (let i = 0; i < p.audio.length && k + i < audio.length; i++) audio[k + i] = Math.max(-1, Math.min(1, p.audio[i])) * 32767; }
  return { audio, words: out, spans };
}

/** Length of the slot a line has on screen, used to choose how fast to read it. */
export function slots(clip: Clip, words: Word[], lines: DubLine[]) {
  const ranges = keepRanges(words, clip.start, clip.end, clip.tighten);
  return lines.map((l, i) => { const from = i ? l.s : clip.start, to = i + 1 < lines.length ? lines[i + 1].s : clip.end; return ranges.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0); });
}

/** A playable file for the preview. */
export function wav(samples: Int16Array, rate = VOICE_RATE) {
  const head = new DataView(new ArrayBuffer(44)), put = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  put(0, "RIFF"); head.setUint32(4, 36 + samples.byteLength, true); put(8, "WAVEfmt "); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true); put(36, "data"); head.setUint32(40, samples.byteLength, true);
  return new Blob([head, samples as Int16Array<ArrayBuffer>], { type: "audio/wav" });
}
