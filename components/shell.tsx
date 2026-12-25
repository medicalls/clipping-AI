"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { rememberVisit, useMe } from "@/lib/api";
import { BRAND } from "@/lib/plans";

export function Logo({ dark = false }: { dark?: boolean }) {
  return <Link href="/" className="block shrink-0" aria-label={`${BRAND.name} home`}><img src={`/brand/logo-on-${dark ? "dark" : "light"}.svg`} alt="" width={940} height={200} className="h-9 w-auto sm:h-10" /></Link>;
}

export function Header({ tone = "milk" }: { tone?: "milk" | "gum" | "dark" }) {
  const me = useMe(), path = usePathname(), dark = tone === "dark";
  useEffect(rememberVisit, []);
  const link = `rounded-control px-3 py-2 text-[15px] font-medium ${dark ? "text-milk/85 hover:text-milk" : "hover:text-cherry"}`;
  return (
    <header className={dark ? "dark bg-cola text-milk" : tone === "gum" ? "bg-gum" : ""}>
      <nav className="mx-auto flex h-18 max-w-7xl items-center gap-1 px-4 sm:px-6" aria-label="Main">
        <Logo dark={dark} />
        <span className="flex-1" />
        {path?.startsWith("/studio") ? (
          <span className="hidden sm:block"><Link className={link} href="/studio">Clips</Link><Link className={link} href="/studio/topic">Topic video</Link></span>
        ) : (
          <span className="hidden sm:block"><Link className={link} href="/pricing">Pricing</Link><Link className={link} href="/compare/opusclip">Compare</Link><Link className={link} href="/guides/clip-a-podcast">Guide</Link></span>
        )}
        {me?.user ? <Link className={`${link} whitespace-nowrap`} href="/account">Account</Link> : <Link className={`${link} whitespace-nowrap`} href="/login">Sign in</Link>}
        {!path?.startsWith("/studio") && <Link href="/studio" className={`btn btn-small ml-1 whitespace-nowrap max-[359px]:hidden ${dark ? "btn-main" : "bg-cola text-milk hover:bg-cola-2"}`}>Open studio</Link>}
      </nav>
    </header>
  );
}

export function Footer() {
  const a = "block w-fit py-1.5 text-milk/80 hover:text-milk";
  return (
    <footer className="dark bg-cola text-milk">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-[1.6fr_1fr_1fr] sm:px-6">
        <div><Logo dark /><p className="mt-4 max-w-xs text-milk/80">{BRAND.tagline}</p></div>
        <div><Link className={a} href="/studio">Studio</Link><Link className={a} href="/studio/topic">Topic video</Link><Link className={a} href="/pricing">Pricing</Link><Link className={a} href="/compare/opusclip">Compared with OpusClip</Link><Link className={a} href="/guides/clip-a-podcast">How to clip a podcast</Link></div>
        <div><Link className={a} href="/privacy">Privacy</Link><Link className={a} href="/terms">Terms</Link><Link className={a} href="/refunds">Refunds</Link><a className={a} href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a></div>
      </div>
    </footer>
  );
}

export function Notice({ children, tone = "warn" }: { children: React.ReactNode; tone?: "warn" | "ok" }) {
  return (
    <p role={tone === "warn" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-control px-4 py-3 text-[15px] leading-snug ${tone === "warn" ? "bg-[#fff1dc] text-warn" : "bg-[#e2f6ec] text-ok"}`}>
      <svg viewBox="0 0 20 20" className="mt-px size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {tone === "warn" ? <path d="M10 3 18 17H2L10 3Zm0 5v4m0 2.5v.01" /> : <path d="m4 10.5 4 4 8-9" />}
      </svg>
      <span>{children}</span>
    </p>
  );
}
