import { z } from "zod";
import type { AstroNames, Locale, RashifalTemplates } from "@/types";
import { astroNamesSchema, rashifalTemplatesSchema } from "./astro-schemas";
import { loadAstroNames, loadRashifalTemplates } from "./astro-loaders";

/**
 * Build-time (server) access to the astrology vocabulary and Rashifal text,
 * validated so a broken file fails the build instead of reaching the site.
 */
const validate = <T>(schema: z.ZodType<T>, data: unknown, file: string): T => {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(`Invalid content in ${file}:\n${z.prettifyError(result.error)}`);
  return result.data;
};

export const getAstroNames = async (locale: Locale): Promise<AstroNames> =>
  validate(astroNamesSchema, await loadAstroNames(locale), `src/content/${locale}/astro.json`);

export const getRashifalTemplates = async (locale: Locale): Promise<RashifalTemplates> =>
  validate(rashifalTemplatesSchema, await loadRashifalTemplates(locale), `src/content/${locale}/rashifal.json`);
