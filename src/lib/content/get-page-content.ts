import { z } from "zod";
import type { Locale, PageContent, PageKey } from "@/types";
import { pageContentSchema } from "./page-schema";
import { loadPageSeed } from "./page-seeds";

/**
 * Loads and validates one page's content from its file in `src/content/`
 * (page words live in the code; the dashboard only shows, hides and orders
 * sections). Throws (failing the build) when the file is malformed, so broken
 * content never reaches the live site.
 */
export const getPageContent = async (page: PageKey, locale: Locale): Promise<PageContent> => {
  const result = pageContentSchema.safeParse(await loadPageSeed(page, locale));
  if (!result.success) {
    throw new Error(`Invalid content for ${page} (${locale}) in src/content/${locale}/:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
};
