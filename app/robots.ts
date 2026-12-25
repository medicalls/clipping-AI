import type { MetadataRoute } from "next";
export const dynamic = "force-static";
export default (): MetadataRoute.Robots => ({ rules: { userAgent: "*", disallow: ["/api/", "/account", "/admin"] }, sitemap: `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://app.loudcut.workers.dev"}/sitemap.xml` });
