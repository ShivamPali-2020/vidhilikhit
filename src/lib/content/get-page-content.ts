import { z } from "zod";
import type { Locale, PageContent, PageKey } from "@/types";

/**
 * Seed content per page and language. In Phase 5 the build reads published
 * content from Supabase instead; these files remain the first seed.
 */
const pageContent: Record<PageKey, Record<Locale, () => Promise<unknown>>> = {
  home: {
    en: () => import("@/content/en/home.json").then((m) => m.default),
    hi: () => import("@/content/hi/home.json").then((m) => m.default),
    mr: () => import("@/content/mr/home.json").then((m) => m.default),
  },
};

/** Shape every page file must have; section content is validated by each section's schema. */
const pageContentSchema = z.object({
  meta: z.object({
    title: z.string().min(1),
    description: z.string().min(1).max(200),
  }),
  sections: z.record(z.string(), z.unknown()),
});

/**
 * Loads and validates one page's content. Throws (failing the build) when the
 * file is malformed, so broken content never reaches the live site.
 */
export const getPageContent = async (page: PageKey, locale: Locale): Promise<PageContent> => {
  const raw = await pageContent[page][locale]();
  const result = pageContentSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Invalid content in src/content/${locale}/${page}.json:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
};
