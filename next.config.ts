import type { NextConfig } from "next";

/**
 * Next.js configuration.
 *
 * The website is built as plain files (`output: "export"`) and served by
 * Cloudflare. All server work lives in the Supabase Edge Functions backend
 * (`supabase/functions/`). See `docs/architecture/SKILL.md`.
 */
const nextConfig: NextConfig = {
  output: "export",
  // `/en/about` is written as `/en/about/index.html`, which static hosts serve cleanly.
  trailingSlash: true,
  // The default image optimizer needs a server; images are pre-optimised instead.
  images: { unoptimized: true },
  experimental: {
    // Each tree (`/`, `/[lang]`) has its own root layout, so one global 404 page
    // is needed for URLs that match no route at all.
    globalNotFound: true,
    // Nudge coding agents when a Next.js security release is out.
    agentUpgrade: "security",
  },
};

export default nextConfig;
