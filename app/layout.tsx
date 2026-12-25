import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BRAND } from "@/lib/plans";

const description = "Loudcut finds the moments worth posting in your podcast, stream or talk, makes them vertical and captions every word. It runs in your browser, so your video stays on your device.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://app.loudcut.workers.dev"),
  title: { default: `${BRAND.name}: ${BRAND.tagline}`, template: `%s | ${BRAND.name}` }, description,
  openGraph: { title: BRAND.tagline, description, siteName: BRAND.name, type: "website", images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#FF9ECF" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
