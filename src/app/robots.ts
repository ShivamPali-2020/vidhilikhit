import type { MetadataRoute } from "next";
import { getPublicEnv } from "@/config/env";
import { seoConfig } from "@/config/seo.config";
import { isIndexable } from "@/lib/seo/metadata";

export const dynamic = "force-static";

/**
 * `robots.txt`. Preview builds (workers.dev) block all crawlers; production
 * allows search engines and AI agents, naming the AI ones, and points to the
 * sitemap and `llms.txt` (docs/seo/SKILL.md → AI search).
 */
export default function robots(): MetadataRoute.Robots {
  if (!isIndexable()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      { userAgent: [...seoConfig.aiCrawlers], allow: "/" },
    ],
    sitemap: `${getPublicEnv().siteUrl}/sitemap.xml`,
  };
}
