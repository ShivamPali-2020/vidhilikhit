import type { MetadataRoute } from "next";
import { getPublicEnv } from "@/config/env";
import { isIndexable } from "@/lib/seo/metadata";

export const dynamic = "force-static";

/**
 * `robots.txt`. Preview builds (workers.dev) block all crawlers; production
 * allows search engines and AI agents (docs/seo/SKILL.md).
 */
export default function robots(): MetadataRoute.Robots {
  if (!isIndexable()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${getPublicEnv().siteUrl}/sitemap.xml`,
  };
}
