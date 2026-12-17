/**
 * Types for the content files in `src/content/<lang>/`.
 *
 * English is the source of truth for the shape; a test checks that Hindi and
 * Marathi files have exactly the same keys.
 */
import type uiEn from "@/content/en/ui.json";

/** Interface labels (navigation, buttons, accessibility text) for one language. */
export type UiDictionary = typeof uiEn;

/** SEO title and description for one page in one language. */
export type PageMeta = {
  title: string;
  /** Whole title for search results and the browser tab, without the " · Vidhilikhit" suffix (the home page leads with the brand). */
  fullTitle?: string;
  description: string;
  /** Added after a page's own description when it still fits in 160 characters (consultation pages: `{duration}`; docs/seo/SKILL.md → Descriptions). */
  descriptionMore?: string;
  /** Short name for breadcrumbs ("Consultations"); defaults to `title`. */
  breadcrumb?: string;
};

/** One step in a breadcrumb trail. The current page has no `href`. */
export type BreadcrumbItem = {
  label: string;
  /** Language-free path. */
  href?: string;
};

/** A breadcrumb trail and its accessible name. */
export type Breadcrumbs = {
  label: string;
  items: BreadcrumbItem[];
};

/** Content of one page in one language: SEO meta + content for each section, keyed by section id. */
export type PageContent = {
  meta: PageMeta;
  sections: Record<string, unknown>;
};

/** Pages whose content lives in `src/content/<lang>/<page>.json`. */
export type PageKey =
  | "home"
  | "services"
  | "service"
  | "about"
  | "remedies"
  | "reviews"
  | "contact"
  | "privacy"
  | "terms"
  | "refund"
  | "disclaimer"
  | "kundli"
  | "kundliMatching"
  | "manglik"
  | "panchang"
  | "horoscope"
  | "horoscopeRashi"
  | "horoscopeYear"
  | "account"
  | "book"
  | "review";

/** Words of the "Get the app" button, its install steps and the notifications switch (`ui.json` → `app`; the dashboard's in `dashboard.json`). */
export type AppLabels = UiDictionary["app"];

/** Words around offers: crossed-out prices, the banner, "15% off" (`ui.json` → `offers`). */
export type OfferLabels = UiDictionary["offers"];

/** Words of a plan's card on the website, the account page and the dashboard's preview (`ui.json` → `plans`). */
export type PlanLabels = UiDictionary["plans"];
