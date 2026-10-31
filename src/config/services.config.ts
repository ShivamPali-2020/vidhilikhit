import type { ServiceCategory, ServiceConfig } from "../types/service.ts";

/**
 * The consultations Siddhesh offers, in display order. Prices and durations
 * are from the old site. Each slug needs matching text in every
 * `src/content/<lang>/services.json` (checked by `npm test`). `asks` sets what
 * the booking form asks for. The backend reads this file too (so it charges
 * the price shown here), which is why it imports types by relative path only.
 */
export const servicesConfig = [
  {
    slug: "complete-birth-chart-readings",
    durationMinutes: 25,
    priceInr: 4999,
    categories: ["life", "career", "love", "wealth"],
    icon: "chart",
    featured: true,
    asks: "birth",
  },
  { slug: "career-consultation", durationMinutes: 25, priceInr: 3299, categories: ["career"], icon: "briefcase", asks: "birth" },
  {
    slug: "love-relationship-solutions",
    durationMinutes: 25,
    priceInr: 2699,
    categories: ["love", "marriage"],
    icon: "heart",
    asks: "birth",
  },
  { slug: "basic-birth-chart-readings", durationMinutes: 20, priceInr: 2199, categories: ["life"], icon: "scroll", asks: "birth" },
  { slug: "match-making", durationMinutes: 30, priceInr: 2199, categories: ["marriage", "love"], icon: "rings", asks: "couple" },
  // The old site's slug was misspelt ("suggetions"); public/_redirects sends the old URL here.
  { slug: "gemstone-suggestions", durationMinutes: 15, priceInr: 1999, categories: ["wealth", "quick"], icon: "gem", asks: "birth" },
  { slug: "prasna-analysis", durationMinutes: 15, priceInr: 1599, categories: ["quick"], icon: "question", asks: "question" },
  { slug: "business-astrology", durationMinutes: 20, priceInr: 1299, categories: ["career", "wealth"], icon: "store", asks: "birth" },
  { slug: "vastu-shastra-consultation", durationMinutes: 25, priceInr: 15599, categories: ["home"], icon: "home", asks: "property" },
] as const satisfies readonly ServiceConfig[];

/** Filter chips, in display order ("all" is added in front by the component). */
export const serviceCategories = [
  "life",
  "career",
  "love",
  "marriage",
  "wealth",
  "home",
  "quick",
] as const satisfies readonly ServiceCategory[];
