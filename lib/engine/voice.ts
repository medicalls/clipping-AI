import { msg } from "@/lib/msg";
import type { Word } from "./types";

export const VOICE_RATE = 44100;
export const VOICES: [string, string][] = [["F1", msg("Lina, warm")], ["F2", msg("Maya, bright")], ["F3", msg("Nora, calm")], ["F4", msg("Zoe, lively")], ["F5", msg("Sara, soft")], ["M1", msg("Adam, steady")], ["M2", msg("Karim, deep")], ["M3", msg("Leo, young")], ["M4", msg("Sam, friendly")], ["M5", msg("Hugo, serious")]];
/** Languages the voice can read, in their own names. Whisper hears them all, so any can be turned into any other. */
export const VOICE_LANGS: [string, string][] = [
  ["en", "English"], ["fr", "Français"], ["ar", "العربية"], ["es", "Español"], ["de", "Deutsch"], ["pt", "Português"], ["it", "Italiano"], ["nl", "Nederlands"], ["tr", "Türkçe"], ["hi", "हिन्दी"],
  ["ja", "日本語"], ["ko", "한국어"], ["ru", "Русский"], ["uk", "Українська"], ["pl", "Polski"], ["id", "Bahasa Indonesia"], ["vi", "Tiếng Việt"], ["ro", "Română"], ["el", "Ελληνικά"], ["cs", "Čeština"],
  ["sv", "Svenska"], ["da", "Dansk"], ["fi", "Suomi"], ["hu", "Magyar"], ["bg", "Български"], ["hr", "Hrvatski"], ["sk", "Slovenčina"], ["sl", "Slovenščina"], ["lt", "Lietuvių"], ["lv", "Latviešu"], ["et", "Eesti"],
];

/** Text as the voice needs it: split accents, plain punctuation, no symbols it would skip. */
export function spokenText(text: string, lang: string) {
  const and: Record<string, string> = { en: "and", fr: "et", ar: "و", es: "y", de: "und", pt: "e", it: "e", nl: "en", tr: "ve" };
  let t = text.replace(/\p{Extended_Pictographic}|\ufe0f|\u200d/gu, "").replace(/\s?&\s?/g, ` ${and[lang] ?? ","} `)
    .replace(/[–—‑]/g, "-").replace(/[“”«»„]/g, '"').replace(/[‘’´`]/g, "'").replace(/…/g, ".").replace(/[#*_~|<>\\^]/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/\s+([,.!?;:])/g, "$1");
  if (!/[.!?؟;:,'")\]。]$/.test(t)) t += ".";
  return t.normalize("NFKD");
}

export function trim(a: Float32Array) {
  let s = 0, e = a.length;
  while (s < e && Math.abs(a[s]) < 0.006) s++;
  while (e > s && Math.abs(a[e - 1]) < 0.006) e--;
  return a.slice(Math.max(0, s - 880), Math.min(a.length, e + 2200));
}

const VOWEL = /[aeiouyàâäéèêëîïôöûùüœæáíóúãõåøаеиоуыэюяіїєαεηιουω\u0627\u0648\u064a\u0649\u0622]/i;
/** Roughly how long a word takes to say. Digits take far longer than one letter. */
const weight = (w: string) => [...w].reduce((n, c) => n + (/\d/.test(c) ? 3.4 : /[%$€£]/.test(c) ? 5 : /[\u0900-\u0dff\u3040-\u30ff]/.test(c) ? 1.8 : /[\u4e00-\u9fff\uac00-\ud7af]/.test(c) ? 2.6 : VOWEL.test(c) ? 1.3 : /\p{L}/u.test(c) ? 0.85 : 0), 0.6);

/** Shares the sound between the words, pinned to the pauses the voice really made. */
export function timing(text: string, audio: Float32Array): Word[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 1 && [...words[0]].length > 9 && /[\u3040-\u9fff]/.test(words[0])) words.splice(0, 1, ...(words[0].match(/.{1,6}/gu) ?? [])); // no spaces in Japanese
  const step = Math.round(VOICE_RATE * 0.01), quiet: boolean[] = [];
  for (let i = 0; i < audio.length; i += step) { let p = 0; for (let j = i; j < Math.min(audio.length, i + step); j++) p = Math.max(p, Math.abs(audio[j])); quiet.push(p < 0.018); }
  const pauses: [number, number][] = [];
  for (let i = 0; i < quiet.length; i++) if (quiet[i]) { let j = i; while (j < quiet.length && quiet[j]) j++; if (j - i >= 9 && i > 5 && j < quiet.length - 5) pauses.push([i * 0.01, j * 0.01]); i = j; }
  const parts: string[][] = [[]];
  words.forEach((w, i) => { parts.at(-1)!.push(w); if (/[,;:،؛]$/.test(w) && i < words.length - 1) parts.push([]); });
  const total = audio.length / VOICE_RATE, longest = [...pauses].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, parts.length - 1).sort((a, b) => a[0] - b[0]);
  const pinned = longest.length === parts.length - 1, groups = pinned ? parts : [words];
  return groups.flatMap((g, i) => {
    const from = pinned && i ? longest[i - 1][1] : 0.02, to = pinned && i < longest.length ? longest[i][0] : total - 0.05;
    const sum = g.reduce((n, w) => n + weight(w), 0);
    let t = from;
    return g.map((w) => { const d = ((to - from) * weight(w)) / sum, out = { t: w, s: t, e: t + d }; t += d; return out; });
  });
}
