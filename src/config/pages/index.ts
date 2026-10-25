import type { FeatureKey } from "@/types";

/**
 * Every public page built from config, with its language-free path. Used by
 * the sitemap; consultation pages are added from `services.config.ts` and the
 * 48 Rashifal pages from `horoscope.config.ts`.
 */
export const sitePages: { path: string; feature?: FeatureKey }[] = [
  { path: "/" },
  { path: "/services/", feature: "services" },
  { path: "/kundli/", feature: "kundli" },
  { path: "/kundli-matching/", feature: "kundliMatching" },
  { path: "/manglik-dosha/", feature: "manglik" },
  { path: "/panchang/", feature: "panchang" },
  { path: "/horoscope/", feature: "horoscope" },
  { path: "/about/", feature: "about" },
  { path: "/remedies/", feature: "remedies" },
  { path: "/reviews/", feature: "reviews" },
  { path: "/contact/", feature: "contact" },
  { path: "/privacy/" },
  { path: "/terms/" },
  { path: "/refund-policy/" },
  { path: "/disclaimer/" },
];
