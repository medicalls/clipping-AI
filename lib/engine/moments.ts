import type { Clip, Transcript, Word } from "./types";

export type Sentence = { text: string; s: number; e: number; from: number; to: number };
export type Candidate = { start: number; end: number; text: string; score: number; reasons: string[]; title: string; trend?: string };
export type FindOptions = { min?: number; max?: number; limit?: number; steer?: string; trends?: string[] };

export function sentences(words: Word[]): Sentence[] {
  const out: Sentence[] = [];
  let from = 0;
  words.forEach((w, i) => {
    const next = words[i + 1];
    const stop = /[.!?؟。…]["')\]]?$/.test(w.t);
    if (next && !stop && next.s - w.e < 1 && !(i - from > 32 && next.s - w.e > 0.3) && i - from < 60) return;
    out.push({ text: words.slice(from, i + 1).map((x) => x.t).join(" "), s: words[from].s, e: w.e, from, to: i });
    from = i + 1;
  });
  return out;
}

// Each pattern covers English, French, Spanish and Arabic.
const SIGNALS: { name: string; weight: number; test: RegExp }[] = [
  { name: "Opens a loop people want closed", weight: 16, test: /\b(nobody (tells|talks)|no one (tells|talks)|here'?s (the|what|why|how)|the (secret|truth|real reason|problem)|what if|turns out|you won'?t believe|personne ne|le secret|la vérité|voici|et si|nadie te|el secreto|la verdad|resulta que)\b|السر|الحقيقة|لا أحد|ماذا لو/i },
  { name: "Confesses a mistake", weight: 15, test: /\b(mistake|i (lost|failed|quit|was wrong|regret)|biggest (mistake|regret)|embarrass\w*|terrified|ashamed|erreur|j'ai (perdu|échoué)|honte|error|perdí|fracas\w*|vergüenza)\b|خطأ|خسرت|فشلت|ندمت/i },
  { name: "Puts a real number on it", weight: 9, test: /(\d[\d,.]*\s?(%|percent|k\b|million|billion|thousand|dollars|euros)?)|[$€£]\s?\d|\b(hundred|thousand|million|billion|mille|millions?|cent|mil|millones|cien)\b|مليون|ألف|مئة/i },
  { name: "Takes a side", weight: 10, test: /\b(never|always|stop|worst|best|wrong|don'?t|hate|overrated|jamais|toujours|arrête\w*|pire|meilleur|nunca|siempre|deja de|peor|mejor)\b|أبدا|دائما|توقف|أسوأ|أفضل/i },
  { name: "Gives steps to copy", weight: 9, test: /\b(three things|first,|step (one|1)|how to|the (strategy|trick|way|rule)|do this|trois choses|d'abord|comment|astuce|tres cosas|primero|cómo|truco)\b|ثلاثة أشياء|أولا|كيف|الطريقة/i },
  { name: "Has a turning point", weight: 8, test: /\b(but then|until|suddenly|that'?s when|everything changed|what changed|and then|mais (là|ensuite)|soudain|tout a changé|pero entonces|de repente|todo cambió)\b|فجأة|لكن|تغير كل/i },
];
const WEAK_START = /^(and|so|but|because|which|that|it|he|she|they|um|uh|yeah|yes|okay|right|like|well|et|donc|mais|parce que|euh|oui|y|pero|porque|entonces|sí|و|يعني|نعم)\b/i;
const HOUSEKEEPING = /\b(thanks? (you )?for (coming|having|listening|watching)|welcome back|subscribe|see you next|check my notes|sponsor|merci (d'être|pour)|abonne|bienvenue|gracias por|suscr[ií]b|bienvenidos)\b|اشترك|أهلا بكم/i;
const FILLER = /^(um+|uh+|erm|hmm+|euh|eh|este|يعني)[,.]?$/i;
const STOP = new Set("the a an and or but of to in on for with is are was were be been it this that you i we they he she my your our their at from as by not do does did have has had what who how why when le la les de des un une et est pas que qui dans pour sur el los las y es en con por para del".split(" "));

export const tokens = (s: string) =>
  (s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !STOP.has(w));

/** The trend that shares the most distinctive words with the text, if the match is convincing. */
export function matchTrend(text: string, trends: string[] = []) {
  const have = new Set(tokens(text));
  let best: string | undefined, top = 0;
  for (const trend of trends) {
    const need = [...new Set(tokens(trend))];
    const hits = need.filter((w) => have.has(w)).length;
    const score = hits / Math.max(1, need.length);
    if (score > top && (hits >= 2 || (need.length === 1 && need[0].length > 4 && hits === 1))) { top = score; best = trend; }
  }
  return top >= 0.5 ? best : undefined;
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

export function findMoments(tr: Transcript, opt: FindOptions = {}): Candidate[] {
  const { min = 15, max = 60, limit = 12 } = opt;
  const list = sentences(tr.words);
  const steer = tokens(opt.steer ?? "");
  const average = tr.loudness.reduce((a, b) => a + b, 0) / Math.max(1, tr.loudness.length);
  const all: Candidate[] = [];

  for (let i = 0; i < list.length; i++) {
    for (let j = i; j < list.length; j++) {
      const start = list[i].s, end = list[j].e, length = end - start;
      if (length > max) break;
      if (length < min && !(j === list.length - 1 && i === 0)) continue;
      const part = list.slice(i, j + 1);
      const text = part.map((p) => p.text).join(" ");
      const words = tr.words.slice(list[i].from, list[j].to + 1);
      const opening = list[i].text + (list[i].e - start < 3 && part[1] ? " " + part[1].text : "");
      let score = 34;
      const reasons: [number, string][] = [];
      for (const s of SIGNALS) {
        // A signal in the first seconds decides whether anyone keeps watching, so it counts double.
        const points = s.test.test(opening) ? s.weight : s.test.test(text) ? s.weight / 2 : 0;
        if (points) { score += points; reasons.push([points, s.name]); }
      }
      if (/[?؟]\s*$/.test(list[i].text) && part.length > 1) { score += 8; reasons.push([8, "Asks a question, then answers it"]); }
      if (WEAK_START.test(list[i].text)) score -= 9;
      if (HOUSEKEEPING.test(text)) score -= 16;
      if (/[?؟,]\s*$/.test(part[part.length - 1].text)) score -= 10;
      const last = part[part.length - 1];
      if (part.length > 1 && last.text.split(" ").length <= 9 && !WEAK_START.test(last.text)) { score += 5; reasons.push([5, "Ends on a line worth quoting"]); }
      score -= 40 * (words.filter((w) => FILLER.test(w.t)).length / Math.max(1, words.length));
      const spoken = words.reduce((a, w) => a + w.e - w.s, 0);
      score += clamp((spoken / length - 0.7) * 30, -10, 5);
      const loud = tr.loudness.slice(Math.floor(start), Math.ceil(end));
      const peak = loud.length ? Math.max(...loud) / Math.max(1e-6, average) : 1;
      if (peak > 1.6) { score += 5; reasons.push([5, "The voice lifts here"]); }
      // Shorter clips are finished more often; the penalty is mild so a full story can still win.
      score -= Math.max(0, length - 35) * 0.25;
      if (steer.length) {
        const have = new Set(tokens(text));
        const hits = steer.filter((w) => have.has(w)).length;
        if (hits) { score += 12 + 6 * hits; reasons.push([20, "Matches what you asked for"]); }
      }
      const trend = matchTrend(text, opt.trends);
      if (trend) { score += 12; reasons.push([14, `People are talking about ${trend} now`]); }
      reasons.sort((a, b) => b[0] - a[0]);
      all.push({ start, end, text, score: Math.round(clamp(score, 1, 99)), reasons: reasons.slice(0, 3).map((r) => r[1]), title: headline(part.map((p) => p.text)), trend });
    }
  }
  all.sort((a, b) => b.score - a.score || a.end - a.start - (b.end - b.start));
  const picked: Candidate[] = [];
  for (const c of all) {
    if (picked.length >= limit) break;
    const clash = picked.some((p) => Math.min(p.end, c.end) - Math.max(p.start, c.start) > 0.3 * Math.min(p.end - p.start, c.end - c.start));
    if (!clash) picked.push(c);
  }
  return picked;
}

/** The strongest short sentence, used until someone writes a better one. */
function headline(parts: string[]) {
  const rate = (s: string) => SIGNALS.reduce((n, x) => n + (x.test.test(s) ? x.weight : 0), 0) - (WEAK_START.test(s) ? 6 : 0) - Math.max(0, s.length - 60) / 5;
  const best = parts.reduce((a, b) => (rate(b) > rate(a) ? b : a));
  const clean = best.replace(/^(honestly\?|well,|so,)\s*/i, "");
  const words = (clean.charAt(0).toUpperCase() + clean.slice(1)).split(" ");
  return words.length <= 11 ? words.join(" ") : words.slice(0, 10).join(" ").replace(/[,.;:]$/, "") + "…";
}

/** Source ranges to keep. Tightening removes long pauses and filler words. */
export function keepRanges(words: Word[], start: number, end: number, tighten: boolean): [number, number][] {
  if (!tighten) return [[start, end]];
  const inside = words.filter((w) => w.e > start && w.s < end && !FILLER.test(w.t));
  if (!inside.length) return [[start, end]];
  const out: [number, number][] = [];
  for (const w of inside) {
    const a = Math.max(start, w.s - 0.12), b = Math.min(end, w.e + 0.16);
    const last = out[out.length - 1];
    if (last && a - last[1] < 0.3 && !fillerBetween(words, last[1], w.s)) last[1] = Math.max(last[1], b);
    else out.push([last ? Math.max(a, last[1]) : a, b]);
  }
  return out.filter(([a, b]) => b - a > 0.05);
}
const fillerBetween = (words: Word[], a: number, b: number) => words.some((w) => w.s >= a - 0.2 && w.e <= b + 0.05 && FILLER.test(w.t));

export const lengthOf = (ranges: [number, number][]) => ranges.reduce((n, [a, b]) => n + b - a, 0);

export function toSource(ranges: [number, number][], t: number) {
  for (const [a, b] of ranges) {
    if (t < b - a) return a + t;
    t -= b - a;
  }
  return ranges[ranges.length - 1][1];
}

export function toElapsed(ranges: [number, number][], t: number) {
  let n = 0;
  for (const [a, b] of ranges) { if (t < a) return n; if (t < b) return n + t - a; n += b - a; }
  return n;
}

export const isFiller = (t: string) => FILLER.test(t);

export function toClip(c: Candidate, i: number): Clip {
  return {
    id: `${Math.round(c.start * 10)}-${Math.round(c.end * 10)}-${i}`, start: Math.max(0, c.start - 0.15), end: c.end + 0.25, score: c.score, title: c.title,
    reasons: c.reasons, trend: c.trend, headline: c.title.endsWith("…") ? "" : c.title, layout: "auto", aspect: "9:16", captions: "loud", captionY: 0.68, accent: "#FFE14A", tighten: true,
  };
}
