import { SITE } from "@/lib/pages";
import type { MetadataRoute } from "next";
export const dynamic = "force-static";
export default (): MetadataRoute.Robots => ({ rules: { userAgent: "*", disallow: ["/api/", "/account", "/admin"] }, sitemap: `${SITE}/sitemap.xml` });
