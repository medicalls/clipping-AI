import type { MetadataRoute } from "next";
import { LANGS, place } from "@/lib/msg";
import { PAGES, SITE } from "@/lib/pages";
export const dynamic = "force-static";
export default (): MetadataRoute.Sitemap => Object.entries(PAGES).filter(([, p]) => !p.hidden).flatMap(([path]) => {
  const languages = Object.fromEntries(LANGS.map(([l]) => [l, SITE + place(l, path)]));
  return LANGS.map(([l]) => ({ url: languages[l], alternates: { languages } }));
});
