import type { NextConfig } from "next";

const isolation = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
];

const config: NextConfig = {
  output: "export",
  experimental: { globalNotFound: true }, // each language has its own root layout
  images: { unoptimized: true },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  // Only used by `next dev`. In production public/_headers and the Worker do the same jobs.
  ...(process.env.NODE_ENV === "development" && {
    headers: async () => [{ source: "/:path*", headers: isolation }],
    rewrites: async () => [{ source: "/api/:path*", destination: "http://localhost:8787/api/:path*" }],
  }),
};

export default config;
