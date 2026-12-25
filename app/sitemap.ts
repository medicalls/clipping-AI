import type { MetadataRoute } from "next";
export const dynamic = "force-static";
const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://app.loudcut.workers.dev";
export default (): MetadataRoute.Sitemap => ["", "/pricing", "/studio", "/studio/topic", "/compare/opusclip", "/guides/clip-a-podcast", "/privacy", "/terms", "/refunds"].map((p) => ({ url: base + (p || "/") }));
