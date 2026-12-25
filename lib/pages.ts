import type { Metadata, Viewport } from "next";
import { LANGS, msg, place, translate, type Lang } from "./msg";
import { BRAND, PLANS, YOUTUBE } from "./plans";
import { WORDS } from "./words";

export type Params = { params: Promise<{ lang: string }> };
export const SITE = process.env.NEXT_PUBLIC_SITE_URL || BRAND.site;
type Info = { title: string; about?: string; hidden?: true };
export const PAGES: Record<string, Info> = {
  "/": { title: "", about: msg("Loudcut turns long videos into short clips, dubs them into 31 languages and makes ads from a photo of your product. It runs in your browser, so your videos stay on your device.") },
  "/pricing": { title: msg("Pricing"), about: msg("Free with {n} exports a month. Creator is ${price} a month.", { n: PLANS.free.exports, price: PLANS.creator.month }) },
  "/studio": { title: msg("Studio"), about: msg("Drop in a long video and get vertical, captioned clips. Everything runs in your browser.") },
  "/studio/topic": { title: msg("Make a video from a topic"), about: msg("Type a topic or pick one people are talking about today. Loudcut writes a short script, reads it aloud and makes the captioned video in your browser.") },
  "/studio/ad": { title: msg("Make a product ad from a photo"), about: msg("Add a photo of your product. Loudcut writes the ad, reads it out loud in 31 languages and cuts it to music, ready for TikTok, Instagram and YouTube.") },
  "/studio/autopilot": { title: YOUTUBE ? msg("Autopilot: videos made and posted for you") : msg("Autopilot: a video series, made for you"), about: YOUTUBE ? msg("Choose a subject, a length and a rhythm. Loudcut writes and makes the videos and schedules them on your YouTube channel.") : msg("Choose a subject, a length and a rhythm. Loudcut writes and makes the videos, each with the day and hour to post it.") },
  "/compare/opusclip": { title: msg("Loudcut compared with OpusClip"), about: msg("Prices, limits and what each one does better, checked against OpusClip's own pages in December 2026.") },
  "/guides/clip-a-podcast": { title: msg("How to clip a podcast"), about: msg("Find the right forty seconds in an hour of talking, open it well, frame it for a phone and post it.") },
  "/privacy": { title: msg("Privacy") }, "/terms": { title: msg("Terms") }, "/refunds": { title: msg("Refunds") },
  "/login": { title: msg("Sign in"), hidden: true }, "/account": { title: msg("Your account"), hidden: true }, "/signed-in": { title: msg("You’re in"), hidden: true }, "/unsubscribed": { title: msg("No more tips"), hidden: true },
};
export const base: Metadata = { metadataBase: new URL(SITE), twitter: { card: "summary_large_image" } };
export const viewport: Viewport = { themeColor: "#FF9ECF" };

export function meta(path: string, given: string): Metadata {
  const lang = given as Lang, p = PAGES[path], t = (s: string) => translate(WORDS[lang], s);
  const title = p.title ? `${t(p.title)} | ${BRAND.name}` : `${BRAND.name}: ${t(BRAND.tagline)}`, description = p.about && t(p.about);
  return {
    title, description, ...(p.hidden && { robots: { index: false } }),
    alternates: p.hidden ? undefined : { canonical: place(lang, path), languages: { ...Object.fromEntries(LANGS.map(([l]) => [l, place(l, path)])), "x-default": path } },
    openGraph: { title: p.title ? t(p.title) : t(BRAND.tagline), description, siteName: BRAND.name, type: "website", locale: { en: "en_US", fr: "fr_FR", ar: "ar_AR" }[lang], images: [{ url: `/og/${lang}.png`, width: 1200, height: 630 }] },
  };
}
