"use client";
import { useEffect, useState } from "react";
import { api, rememberVisit, useMe } from "@/lib/api";
import { Link, useLang, useT, useWhere } from "@/lib/i18n";
import { LANGS, msg, place, type Lang } from "@/lib/msg";
import { BRAND } from "@/lib/plans";

export function Logo({ dark = false }: { dark?: boolean }) {
  const t = useT();
  return <Link href="/" className="block shrink-0" aria-label={t("{name} home", { name: BRAND.name })}><img src={`/brand/logo-on-${dark ? "dark" : "light"}.svg`} alt="" width={940} height={200} className="h-8 w-auto max-[375px]:h-6 sm:h-10" /></Link>;
}

const remember = (lang: Lang) => { try { localStorage.setItem("lc_lang", lang); } catch { /* private mode */ } };

/** Goes to the same page in another language and keeps the choice. */
const SHORT: Record<Lang, string> = { en: "EN", fr: "FR", ar: "ع" };
export function LangSwitch({ className = "", short = false }: { className?: string; short?: boolean }) {
  const t = useT(), lang = useLang(), where = useWhere();
  return ( // phones show a short name so the header fits, with the real menu lying invisibly on top
    <span className={`relative inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-1.5 text-[15px] font-medium focus-within:outline-3 focus-within:outline-offset-2 ${className}`}>
      <span aria-hidden className={short ? "min-[431px]:hidden" : "hidden"}>{SHORT[lang]}</span><span aria-hidden className={short ? "max-[430px]:hidden" : ""}>{LANGS.find(([id]) => id === lang)![1]}</span>
      <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg>
      <select aria-label={t("Language of the site")} value={lang} className="absolute inset-0 w-full cursor-pointer text-base opacity-0 [&>option]:bg-milk [&>option]:text-cola"
        onChange={(e) => { const l = e.target.value as Lang; remember(l); location.href = place(l, where) + location.search; }}>
        {LANGS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </span>
  );
}

const OFFER: Record<Lang, [string, string, string]> = { en: ["Loudcut is also in English.", "Switch to English", "No thanks"], fr: ["Loudcut existe aussi en français.", "Passer en français", "Non merci"], ar: ["Loudcut متاح أيضًا بالعربية.", "التبديل إلى العربية", "لا شكرًا"] };
/** Offers the browser's own language once, on the first visit. */
function Offer() {
  const lang = useLang(), where = useWhere(), [other, setOther] = useState<Lang>();
  useEffect(() => { let kept: string | null = "x"; try { kept = localStorage.getItem("lc_lang"); } catch { /* private mode */ } const mine = navigator.languages.map((l) => l.slice(0, 2)).find((l): l is Lang => l === "en" || l === "fr" || l === "ar"); if (!kept && mine && mine !== lang) setOther(mine); }, [lang]);
  if (!other) return null;
  const [text, yes, no] = OFFER[other];
  return <div dir={other === "ar" ? "rtl" : "ltr"} lang={other} className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 bg-lemon px-4 py-2 text-[15px] text-cola"><p>{text}</p><a className="min-h-9 content-center font-bold underline underline-offset-4" href={place(other, where)} onClick={() => remember(other)}>{yes}</a><button className="min-h-9" onClick={() => { remember(lang); setOther(undefined); }}>{no}</button></div>;
}

const TOOLS = [["/studio", msg("Clips")], ["/studio/ad", msg("Product ad")], ["/studio/topic", msg("Topic video")], ["/studio/autopilot", msg("Autopilot")]] as const;

export function Header({ tone = "milk" }: { tone?: "milk" | "gum" | "dark" }) {
  const t = useT(), lang = useLang(), me = useMe(), where = useWhere(), dark = tone === "dark", studio = where.startsWith("/studio");
  useEffect(rememberVisit, []);
  // Emails follow the language someone last used the site in.
  useEffect(() => { if (me?.user && me.user.lang !== lang) void api("/me", { lang }, "PATCH").catch(() => {}); }, [me?.user?.id, lang]); // eslint-disable-line
  const link = `rounded-control px-3 py-2 text-[15px] font-medium whitespace-nowrap ${dark ? "text-milk/85 hover:text-milk" : "hover:text-cherry"}`;
  const tools = (cls: string) => TOOLS.map(([href, name]) => { const on = where === href; return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`${cls} ${on ? "bg-cola-2 !text-milk" : ""}`}>{t(name)}</Link>; });
  return (
    <>
      <Offer />
      <header className={dark ? "dark bg-cola text-milk" : tone === "gum" ? "bg-gum" : ""}>
        <nav className="mx-auto flex h-18 max-w-7xl items-center gap-1 px-4 sm:px-6" aria-label={t("Main")}>
          <Logo dark={dark} />
          <span className="flex-1" />
          {studio ? <span className="hidden md:flex">{tools(link)}</span>
            : <span className="hidden md:block"><Link className={link} href="/studio/ad">{t("Product ads")}</Link><Link className={link} href="/studio/autopilot">{t("Autopilot")}</Link><Link className={link} href="/pricing">{t("Pricing")}</Link></span>}
          <LangSwitch short className={dark ? "text-milk/85" : ""} />
          {me?.user ? <Link className={link} href="/account">{t("Account")}</Link> : <Link className={`${link} ${studio ? "" : "max-[430px]:hidden"}`} href="/login">{t("Sign in")}</Link>}
          {!studio && <Link href="/studio" className="btn btn-small ms-1 bg-cola max-[375px]:px-3 whitespace-nowrap text-milk hover:bg-cola-2">{t("Open studio")}</Link>}
        </nav>
        {studio && <div className="thin-scroll flex gap-1 overflow-x-auto px-3 pb-1 md:hidden">{tools(`${link} shrink-0`)}</div>}
      </header>
    </>
  );
}

export function Footer() {
  const t = useT();
  const a = "block w-fit py-1.5 text-milk/80 hover:text-milk";
  return (
    <footer className="dark bg-cola text-milk">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-[1.6fr_1fr_1fr_1fr] sm:px-6">
        <div><Logo dark /><p className="mt-4 max-w-xs text-milk/80">{t(BRAND.tagline)}</p><LangSwitch className="mt-4 -ms-1 text-milk" /></div>
        <div>{TOOLS.map(([href, name]) => <Link key={href} className={a} href={href}>{t(name)}</Link>)}</div>
        <div><Link className={a} href="/pricing">{t("Pricing")}</Link><Link className={a} href="/compare/opusclip">{t("Compared with OpusClip")}</Link><Link className={a} href="/guides/clip-a-podcast">{t("How to clip a podcast")}</Link></div>
        <div><Link className={a} href="/privacy">{t("Privacy")}</Link><Link className={a} href="/terms">{t("Terms")}</Link><Link className={a} href="/refunds">{t("Refunds")}</Link><a className={a} href={`mailto:${BRAND.contact}`}><bdi>{BRAND.contact}</bdi></a></div>
      </div>
    </footer>
  );
}

export function Notice({ children, tone = "warn" }: { children: React.ReactNode; tone?: "warn" | "ok" }) {
  const t = useT();
  return (
    <p role={tone === "warn" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-control px-4 py-3 text-[15px] leading-snug ${tone === "warn" ? "bg-[#fff1dc] text-warn" : "bg-[#e2f6ec] text-ok"}`}>
      <svg viewBox="0 0 20 20" className="mt-px size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {tone === "warn" ? <path d="M10 3 18 17H2L10 3Zm0 5v4m0 2.5v.01" /> : <path d="m4 10.5 4 4 8-9" />}
      </svg>
      <span>{typeof children === "string" ? t(children) : children}</span>
    </p>
  );
}
