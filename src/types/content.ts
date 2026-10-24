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
  description: string;
};

/** Content of one page in one language: SEO meta + content for each section, keyed by section id. */
export type PageContent = {
  meta: PageMeta;
  sections: Record<string, unknown>;
};

/** Pages whose content lives in `src/content/<lang>/<page>.json`. */
export type PageKey = "home";
