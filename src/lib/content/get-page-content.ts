import { z } from "zod";
import type { Locale, PageContent, PageKey } from "@/types";
import { pageContentSchema } from "./page-schema";
import { mergePatch } from "./patch";
import { loadPageSeed, pageKey } from "./page-seeds";
import { publishedChanges } from "./published";

/**
 * Loads and validates one page's content: the seed file with the dashboard's
 * published changes laid over it. Throws (failing the build) when the result
 * is malformed, so broken content never reaches the live site.
 */
export const getPageContent = async (page: PageKey, locale: Locale): Promise<PageContent> => {
  const raw = mergePatch(await loadPageSeed(page, locale), publishedChanges(pageKey(page, locale)));
  const result = pageContentSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Invalid content for ${page} (${locale}): src/content/${locale}/ with the dashboard's published changes (${pageKey(page, locale)}):\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
};
