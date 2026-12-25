// Turns English text into the sound symbols the Kokoro voice reads.
// Written for Loudcut so the usual espeak dependency, which is GPL, isn't needed.

export type Dictionary = Map<string, [string, string?]>;
export const readDictionary = (text: string): Dictionary => new Map(text.split("\n").map((l) => { const [w, a, b] = l.split("\t"); return [w, [a, b]]; }));

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const ORDINALS: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };

export function numberWords(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : "");
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${numberWords(n % 100)}` : ""}`;
  for (const [size, name] of [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]] as const)
    if (n >= size) return `${numberWords(Math.floor(n / size))} ${name}${n % size ? ` ${numberWords(n % size)}` : ""}`;
  return String(n);
}
const ordinal = (n: number) => numberWords(n).replace(/\w+$/, (w) => ORDINALS[w] ?? (w.endsWith("y") ? `${w.slice(0, -1)}ieth` : `${w}th`));
const yearWords = (n: number) => (n % 100 === 0 ? (n % 1000 === 0 ? numberWords(n) : `${numberWords(n / 100)} hundred`) : n >= 2000 && n < 2010 ? numberWords(n) : `${numberWords(Math.floor(n / 100))} ${n % 100 < 10 ? `oh ${ONES[n % 100]}` : numberWords(n % 100)}`);
const plain = (s: string) => { const [a, b] = s.replace(/,/g, "").split("."); const whole = Number(a); return (whole < 1e15 ? numberWords(whole) : [...a].map((d) => ONES[+d]).join(" ")) + (b ? ` point ${[...b].map((d) => ONES[+d]).join(" ")}` : ""); };
const SHORT: Record<string, string> = { "mr.": "mister", "mrs.": "missus", "ms.": "miz", "dr.": "doctor", "vs.": "versus", "vs": "versus", "etc.": "etcetera", "e.g.": "for example", "i.e.": "that is", "&": "and", "+": "plus", "=": "equals", "@": "at", "%": "percent", "st.": "saint" };
const MONEY: Record<string, [string, string]> = { $: ["dollar", "dollars"], "€": ["euro", "euros"], "£": ["pound", "pounds"] };

/** What is said aloud for one written word: "$1.5M" becomes "one point five million dollars". */
export function spoken(word: string): string {
  const w = word.replace(/^[("'“‘\[]+|[)"'”’\],;:!?…]+$/g, "");
  if (SHORT[w.toLowerCase()]) return SHORT[w.toLowerCase()];
  const bare = w.replace(/\.$/, "");
  let m: RegExpMatchArray | null;
  if ((m = bare.match(/^([$€£])(\d[\d,]*(?:\.\d+)?)([kmb]|bn)?$/i))) {
    const size = { k: "thousand", m: "million", b: "billion", bn: "billion" }[m[3]?.toLowerCase() ?? ""] ?? "";
    const cents = !size && m[2].match(/^([\d,]+)\.(\d\d)$/);
    if (cents) return `${plain(cents[1])} ${MONEY[m[1]][cents[1] === "1" ? 0 : 1]}${+cents[2] ? ` ${numberWords(+cents[2])}` : ""}`;
    return `${plain(m[2])} ${size ? `${size} ` : ""}${MONEY[m[1]][m[2] === "1" && !size ? 0 : 1]}`;
  }
  if ((m = bare.match(/^(\d[\d,]*(?:\.\d+)?)%$/))) return `${plain(m[1])} percent`;
  if ((m = bare.match(/^(\d+)(st|nd|rd|th)$/i))) return ordinal(+m[1]);
  if ((m = bare.match(/^(\d{1,2}):(\d\d)([ap]m)?$/i))) return `${numberWords(+m[1])}${+m[2] ? ` ${+m[2] < 10 ? "oh " : ""}${numberWords(+m[2])}` : m[3] ? "" : " o'clock"}${m[3] ? ` ${m[3][0].toUpperCase()} M` : ""}`;
  if ((m = bare.match(/^(1[1-9]|20)(\d\d)(s?)$/))) { const y = yearWords(+(m[1] + m[2])); return m[3] ? y.replace(/y$/, "ies").replace(/([^s])$/, "$1s") : y; }
  if ((m = bare.match(/^(\d[\d,]*(?:\.\d+)?)([kmbx])$/i))) return `${plain(m[1])} ${{ k: "thousand", m: "million", b: "billion", x: "times" }[m[2].toLowerCase()]}`;
  if ((m = bare.match(/^(\d+)[-–](\d+)$/))) return `${numberWords(+m[1])} to ${numberWords(+m[2])}`;
  if (/^\d[\d,]*(\.\d+)?$/.test(bare)) return plain(bare);
  if (/\d/.test(bare)) return (bare.match(/\d+|[A-Za-z]+/g) ?? []).map((p) => (/\d/.test(p) ? plain(p) : p)).join(" ");
  return w.replace(/[#@*_~^<>|\\/]+/g, " ").replace(/[-–]+/g, " ").trim();
}

const VOWEL = /^[ˈˌ]?[AIOWYiuæɑɔəɛɜɪʊʌᵊᵻɐ]/;
const NAMES: Record<string, string> = { A: "ˈA", B: "bˈi", C: "sˈi", D: "dˈi", E: "ˈi", F: "ˈɛf", G: "ʤˈi", H: "ˈAʧ", I: "ˈI", J: "ʤˈA", K: "kˈA", L: "ˈɛl", M: "ˈɛm", N: "ˈɛn", O: "ˈO", P: "pˈi", Q: "kjˈu", R: "ˈɑɹ", S: "ˈɛs", T: "tˈi", U: "jˈu", V: "vˈi", W: "dˈʌbᵊlju", X: "ˈɛks", Y: "wˈI", Z: "zˈi" };
// Longest match first. Used only for words the dictionary doesn't know, such as brand names.
const RULES: [string, string][] = Object.entries({
  tion: "ʃᵊn", sion: "ʒᵊn", ture: "ʧəɹ", ought: "ɔt", aught: "ɔt", ough: "O", eigh: "A", igh: "I", tch: "ʧ", dge: "ʤ", sch: "sk", ing: "ɪŋ", ank: "æŋk", ink: "ɪŋk", ous: "əs",
  ch: "ʧ", sh: "ʃ", th: "θ", ph: "f", wh: "w", ck: "k", ng: "ŋ", qu: "kw", kn: "n", wr: "ɹ", gh: "ɡ", ee: "i", ea: "i", oo: "u", ou: "W", ow: "O", oi: "Y", oy: "Y", ai: "A", ay: "A", au: "ɔ", aw: "ɔ", ew: "u", ie: "i", oa: "O", ue: "u", ui: "u",
  ar: "ɑɹ", er: "əɹ", ir: "ɜɹ", or: "ɔɹ", ur: "ɜɹ", bb: "b", cc: "k", dd: "d", ff: "f", gg: "ɡ", ll: "l", mm: "m", nn: "n", pp: "p", rr: "ɹ", ss: "s", tt: "t", zz: "z", ce: "s", ci: "sɪ", ge: "ʤ", cy: "si",
  a: "æ", b: "b", c: "k", d: "d", e: "ɛ", f: "f", g: "ɡ", h: "h", i: "ɪ", j: "ʤ", k: "k", l: "l", m: "m", n: "n", o: "ɑ", p: "p", q: "k", r: "ɹ", s: "s", t: "t", u: "ʌ", v: "v", w: "w", x: "ks", y: "i", z: "z",
}).sort((a, b) => b[0].length - a[0].length) as [string, string][];
const LONG: Record<string, string> = { a: "A", e: "i", i: "I", o: "O", u: "u", y: "I" };

function guess(word: string) {
  let s = word.toLowerCase().replace(/[^a-z]/g, ""), out = "";
  while (s) {
    const magic = s.match(/^([aeiouy])([bcdfgklmnpstvz])e$/); // "vibe", "cake"
    if (magic) { out += LONG[magic[1]] + (magic[2] === "c" ? "s" : magic[2] === "g" ? "ʤ" : magic[2]); break; }
    if (/^[aiou]$/.test(s) && out) { out += { a: "ə", i: "i", o: "O", u: "u" }[s]; break; }
    if (s === "e" && out) break;
    const [k, v] = RULES.find(([k]) => s.startsWith(k))!;
    out += v; s = s.slice(k.length);
  }
  return out.replace(/[AIOWYiuæɑɔəɛɜɪʊʌ]/, "ˈ$&");
}
const plural = (p: string) => p + (/[szʃʒʧʤ]$/.test(p) ? "ᵻz" : /[ptkfθ]$/.test(p) ? "s" : "z");
const past = (p: string) => p + (/[td]$/.test(p) ? "ᵻd" : /[pkfθʃsʧ]$/.test(p) ? "t" : "d");

export function lookUp(word: string, dict: Dictionary, verb = false): string {
  const w = word.replace(/’/g, "'"), low = w.toLowerCase();
  const get = (k: string) => { const e = dict.get(k); return e && (verb && e[1] ? e[1] : e[0]); };
  const known = get(w) ?? get(low) ?? get(low[0]?.toUpperCase() + low.slice(1));
  if (known) return known;
  const mixed = w.match(/^([A-Za-z]*[a-z])([A-Z]{2,5})$/); // "ChatGPT"
  if (mixed) return `${lookUp(mixed[1], dict)} ${lookUp(mixed[2], dict)}`;
  if (/^[A-Z]{2,5}s?$/.test(w)) return [...w.replace(/s$/, "")].map((c) => NAMES[c]).join("") + (/s$/.test(w) ? "z" : "");
  if (/^[A-Z]$/i.test(w)) return NAMES[w.toUpperCase()];
  const stem = (...tries: string[]) => { for (const t of tries) { const p = get(t); if (p) return p; } };
  let p: string | undefined;
  if (low.endsWith("'s") || low.endsWith("s'")) return plural(lookUp(low.slice(0, -2) + (low.endsWith("s'") ? "s" : ""), dict));
  if (low.endsWith("s") && (p = stem(low.slice(0, -1), low.replace(/es$/, ""), low.replace(/ies$/, "y")))) return plural(p);
  if (low.endsWith("ed") && (p = stem(low.slice(0, -1), low.slice(0, -2), low.slice(0, -3), low.replace(/ied$/, "y")))) return past(p);
  if (low.endsWith("ing") && (p = stem(low.slice(0, -3), `${low.slice(0, -3)}e`, low.slice(0, -4)))) return `${p}ɪŋ`;
  if (low.endsWith("er") && (p = stem(low.slice(0, -2), low.slice(0, -1), low.slice(0, -3)))) return `${p}əɹ`;
  if (low.endsWith("ly") && (p = stem(low.slice(0, -2)))) return `${p}li`;
  // "LoudCut", "loudcut": two known words side by side, the longer the first the better.
  for (let i = low.length - 3; i >= 3; i--) { const a = get(low.slice(0, i)), b = get(low.slice(i)); if (a && b) return a + b.replace("ˈ", "ˌ"); }
  return guess(w);
}

const VERB_AFTER = new Set("to i you we they will can would could should must who don't didn't cannot can't won't".split(" "));

/** One entry per written word, so captions can follow the voice. */
export function pronounce(text: string, dict: Dictionary): { word: string; sounds: string }[] {
  const written = text.replace(/[—–]/g, ", ").replace(/\.{3}/g, "…").split(/\s+/).filter((w) => /[\p{L}\p{N}$€£%&]/u.test(w));
  const parts = written.map((w) => spoken(w).split(/\s+/).filter((p) => /[A-Za-z]/.test(p)).map((p) => p.replace(/[^A-Za-z'’.]/g, "").replace(/\.+$/, "")).filter(Boolean));
  return written.map((word, i) => {
    const sounds = parts[i].map((p, k) => {
      const low = p.toLowerCase(), next = parts[i][k + 1] ?? parts[i + 1]?.[0], after = next ? lookUp(next, dict) : "";
      if (low === "the") return VOWEL.test(after) ? "ði" : "ðə";
      if (low === "a" && p !== "A") return "ɐ";
      if (low === "an") return "ɐn";
      if (low === "to") return VOWEL.test(after) ? "tʊ" : "tə";
      if (p === "I") return "ˌI";
      if (low === "used" && next?.toLowerCase() === "to") return "jˈus";
      return lookUp(p, dict, VERB_AFTER.has((parts[i][k - 1] ?? parts[i - 1]?.at(-1) ?? "").toLowerCase()));
    }).join(" ");
    const end = word.match(/([,;:.!?…])["'”’)\]]*$/)?.[1] ?? "";
    return { word, sounds: sounds + (end || (i === written.length - 1 ? "." : "")) };
  }).filter((w) => w.sounds.length > 1);
}
