import "../globals.css";
import { LangProvider } from "@/lib/i18n";
import type { Lang } from "@/lib/msg";
import { WORDS } from "@/lib/words";
export { base as metadata, viewport } from "@/lib/pages";

export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: "fr" }, { lang: "ar" }];
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  return <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}><body><LangProvider lang={lang} words={WORDS[lang]}>{children}</LangProvider></body></html>;
}
