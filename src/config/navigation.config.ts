import type { NavigationConfig } from "@/types";

/**
 * Navigation links. `href`s are language-free; the current locale is added
 * when they are rendered. Items whose feature is off are hidden automatically
 * (see `features.config.ts`). Labels come from `ui.json` → `nav`.
 */
export const navigationConfig = {
  header: [
    { label: "services", href: "/services/", feature: "services" },
    { label: "kundli", href: "/kundli/", feature: "kundli" },
    { label: "kundliMatching", href: "/kundli-matching/", feature: "kundliMatching" },
    { label: "horoscope", href: "/horoscope/", feature: "horoscope" },
    { label: "panchang", href: "/panchang/", feature: "panchang" },
    { label: "remedies", href: "/remedies/", feature: "remedies" },
    { label: "about", href: "/about/", feature: "about" },
  ],
  mobileMenuExtras: [
    { label: "reviews", href: "/reviews/", feature: "reviews" },
    { label: "contact", href: "/contact/", feature: "contact" },
  ],
  mobileTabBar: [
    { label: "home", href: "/", icon: "home" },
    { label: "kundli", href: "/kundli/", feature: "kundli", icon: "sparkles" },
    { label: "horoscope", href: "/horoscope/", feature: "horoscope", icon: "sun" },
    { label: "book", href: "/services/", feature: "services", icon: "calendar" },
    { label: "account", href: "/account/", feature: "account", icon: "user" },
  ],
  headerCta: { label: "bookNow", href: "/services/", feature: "services" },
  footer: {
    columns: [
      {
        title: "tools",
        links: [
          { label: "kundli", href: "/kundli/", feature: "kundli" },
          { label: "kundliMatching", href: "/kundli-matching/", feature: "kundliMatching" },
          { label: "manglik", href: "/manglik-dosha/", feature: "manglik" },
          { label: "panchang", href: "/panchang/", feature: "panchang" },
          { label: "horoscope", href: "/horoscope/", feature: "horoscope" },
        ],
      },
      { title: "rashifal", links: "rashis" },
      { title: "consultations", links: "services" },
      {
        title: "company",
        links: [
          { label: "about", href: "/about/", feature: "about" },
          { label: "remedies", href: "/remedies/", feature: "remedies" },
          { label: "reviews", href: "/reviews/", feature: "reviews" },
          { label: "contact", href: "/contact/", feature: "contact" },
        ],
      },
      {
        title: "legal",
        links: [
          { label: "privacy", href: "/privacy/" },
          { label: "terms", href: "/terms/" },
          { label: "refund", href: "/refund-policy/" },
          { label: "disclaimer", href: "/disclaimer/" },
        ],
      },
    ],
    badges: [
      { icon: "lock", label: "private" },
      { icon: "video", label: "meet" },
      { icon: "languages", label: "languages" },
      { icon: "shield", label: "razorpay", feature: "booking" },
    ],
  },
} as const satisfies NavigationConfig;
