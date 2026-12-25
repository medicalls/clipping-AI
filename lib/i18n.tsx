"use client";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { createContext, Fragment, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import { place, translate, type Lang, type Vars, type Words } from "./msg";

const Context = createContext<{ lang: Lang; words: Words }>({ lang: "en", words: {} });
export function LangProvider({ lang, words, children }: { lang: Lang; words: Words; children: ReactNode }) {
  return <Context value={useMemo(() => ({ lang, words }), [lang, words])}>{children}</Context>;
}
export const useLang = () => useContext(Context).lang;
export function useT() { const { words } = useContext(Context); return useMemo(() => (text: string, vars?: Vars) => translate(words, text, vars), [words]); }
export const usePlace = () => { const lang = useLang(); return useMemo(() => (path: string) => place(lang, path), [lang]); };
/** The page address without its language. */
export function useWhere() { const p = usePathname() ?? "/"; return p.replace(/^\/(fr|ar)(?=\/|$)/, "") || "/"; }

export function Link({ href, ...rest }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) { return <NextLink href={usePlace()(href)} {...rest} />; }

type Tags = Record<string, (inside: ReactNode) => ReactNode>;
/** Text with links or bold parts: <T k="See the <a>terms</a>." a={(x) => <Link href="/terms">{x}</Link>} /> */
export function T({ k, vars, ...tags }: { k: string; vars?: Vars } & { [tag: string]: any }) {
  return <>{rich(useT()(k, vars), tags as Tags)}</>;
}
export const rich = (text: string, tags: Tags): ReactNode =>
  text.split(/(<(\w+)>[\s\S]*?<\/\2>)/g).filter((_, i) => i % 3 !== 2).map((part, i) => {
    const m = part.match(/^<(\w+)>([\s\S]*)<\/\1>$/);
    return <Fragment key={i}>{m ? (tags[m[1]] ?? ((x) => (m[1] === "b" ? <b>{x}</b> : x)))(m[2]) : part}</Fragment>;
  });
const LOCALE = { en: "en-US", fr: "fr-FR", ar: "ar-u-nu-latn" } as const;
export const useDay = () => { const lang = useLang(); return (t: number, o: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric" }) => new Date(t).toLocaleDateString(LOCALE[lang], o); };
export const useNumber = () => { const lang = useLang(); return (n: number) => n.toLocaleString(LOCALE[lang]); };
