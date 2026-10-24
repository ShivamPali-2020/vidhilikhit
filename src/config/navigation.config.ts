import type { NavigationConfig } from "@/types";

/**
 * Navigation links. `href`s are language-free; the current locale is added
 * when they are rendered. Items whose feature is off are hidden automatically
 * (see `features.config.ts`).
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
  mobileTabBar: [
    { label: "home", href: "/", icon: "home" },
    { label: "kundli", href: "/kundli/", feature: "kundli", icon: "sparkles" },
    { label: "horoscope", href: "/horoscope/", feature: "horoscope", icon: "sun" },
    { label: "book", href: "/services/", feature: "booking", icon: "calendar" },
    { label: "account", href: "/account/", feature: "account", icon: "user" },
  ],
  headerCta: { label: "bookNow", href: "/services/", feature: "booking" },
} as const satisfies NavigationConfig;
