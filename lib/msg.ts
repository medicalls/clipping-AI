export type Lang = "en" | "fr" | "ar";
export const LANGS: [Lang, string][] = [["en", "English"], ["fr", "Français"], ["ar", "العربية"]];
export const isLang = (v: unknown): v is Lang => v === "en" || v === "fr" || v === "ar";
export type Words = Record<string, string>;
export type Vars = Record<string, string | number>;

/** A message that travels with its numbers and names, so whoever shows it can translate it first. */
export const msg = (key: string, vars?: Vars) => (vars ? `${key}\u0001${JSON.stringify(vars)}` : key);

/** English text is the key. Missing translations fall back to English, and `npm run words` lists them. */
export function translate(words: Words, text: string, vars?: Vars): string {
  const [key, packed] = text.split("\u0001");
  const values = packed ? { ...JSON.parse(packed), ...vars } : vars;
  const out = words[key] ?? key;
  return values ? out.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m)) : out;
}
export const place = (lang: Lang, path: string) => (lang === "en" || /^(https?:|mailto:|#)/.test(path) ? path : path === "/" ? `/${lang}` : `/${lang}${path}`);
