import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site.config";
import { getPublicEnv } from "@/config/env";
import { themeConfig } from "@/config/theme.config";
import { getDictionary } from "@/lib/i18n/dictionary";

export const dynamic = "force-static";

/**
 * The web app manifest: what makes the site installable as an app (Android,
 * computers, and iPhone's "Add to Home Screen"), with its name, icons and
 * colours (docs/app/SKILL.md). It opens at `/`, which picks the visitor's
 * language; the app is the website, so it updates with every deploy.
 * `related_applications` names the app itself, so Chrome and Edge can tell
 * the site it's installed already (`getInstalledRelatedApps`, which hides
 * "Get the app"). Icons: `scripts/build-app-icons.mjs`.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const dict = await getDictionary("en");
  return {
    id: "/",
    name: `${siteConfig.name} · ${siteConfig.practice}`,
    short_name: siteConfig.name,
    description: dict.brand.tagline,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: themeConfig.colors.light.bg,
    theme_color: themeConfig.brand.indigo,
    categories: ["lifestyle"],
    related_applications: [{ platform: "webapp", url: `${getPublicEnv().siteUrl}/manifest.webmanifest` }],
    prefer_related_applications: false,
    icons: [
      { src: "/app/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
