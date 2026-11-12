import { z } from "zod";
import remediesEn from "@/content/en/remedies.json";
import servicesEn from "@/content/en/services.json";
import remediesHi from "@/content/hi/remedies.json";
import servicesHi from "@/content/hi/services.json";
import remediesMr from "@/content/mr/remedies.json";
import servicesMr from "@/content/mr/services.json";
import reviewsFile from "@/content/reviews.json";
import { remediesConfig } from "@/config/remedies.config";
import { servicesConfig } from "@/config/services.config";
import { withComboWorth } from "@/lib/combos/combo";
import { mergePatch } from "@/lib/content/patch";
import { publishedChanges } from "@/lib/content/published";
import type { Locale, Remedy, Review, Service, ServicesCatalog } from "@/types";
import { applyServiceChanges, type LiveService } from "./service-overrides";
import { remediesCatalogSchema, reviewsFileSchema, servicesCatalogSchema } from "./schemas";

/**
 * Reads the shared catalogs (consultations, remedies, reviews) for one
 * language. Used by Server Components only - the JSON for all languages is
 * imported here, so never import this module into a client component.
 *
 * Invalid or missing text throws, which fails the build. Consultations come
 * from the seed files with the dashboard's published changes laid over them
 * (prices, order, visibility, new ones, their words).
 */

const servicesFiles: Record<Locale, unknown> = { en: servicesEn, hi: servicesHi, mr: servicesMr };
const remediesFiles: Record<Locale, unknown> = { en: remediesEn, hi: remediesHi, mr: remediesMr };

/** Validates a file once and remembers the result. */
const parseOnce = <T>(schema: z.ZodType<T>, label: string) => {
  const cache = new Map<unknown, T>();
  return (raw: unknown): T => {
    const hit = cache.get(raw);
    if (hit) return hit;
    const result = schema.safeParse(raw);
    if (!result.success) throw new Error(`Invalid ${label}:\n${z.prettifyError(result.error)}`);
    cache.set(raw, result.data);
    return result.data;
  };
};

const parseServices = parseOnce(servicesCatalogSchema, "services.json");
const parseRemedies = parseOnce(remediesCatalogSchema, "remedies.json");
const parseReviews = parseOnce(reviewsFileSchema, "src/content/reviews.json");

/** Text for `key`, or a build-failing error naming the file to fix. */
const requireText = <T>(items: Record<string, T>, key: string, file: string): T => {
  const text = items[key];
  if (!text) throw new Error(`Missing "${key}" in src/content/${file}`);
  return text;
};

/** Filter labels and every consultation's text for one language, with published edits. */
export const getServicesCatalog = (locale: Locale): ServicesCatalog =>
  parseServices(mergePatch(servicesFiles[locale], publishedChanges(`services:${locale}`)));

/** Every consultation with published changes, hidden ones included (marked), in display order; a combo with parts has its Worth from their prices. */
export const getServiceConfigs = (): LiveService[] => withComboWorth(applyServiceChanges(servicesConfig, publishedChanges("services")));

/**
 * Every consultation shown on the site, in display order, with its text in
 * `locale`. A consultation added in the dashboard without words in this
 * language uses its English ones; one without any is left out.
 */
export const getServices = (locale: Locale): Service[] => {
  const { items } = getServicesCatalog(locale);
  const english = locale === "en" ? items : getServicesCatalog("en").items;
  const seeded = new Set<string>(servicesConfig.map((service) => service.slug));
  return getServiceConfigs()
    .filter((config) => !config.hidden)
    .flatMap((config): Service[] => {
      const text = seeded.has(config.slug) ? requireText(items, config.slug, `${locale}/services.json`) : (items[config.slug] ?? english[config.slug]);
      return text ? [{ ...config, ...text }] : [];
    });
};

/**
 * The single consultations shown on the site (combos left out): the ones with
 * their own page, in the sitemap, the footer and the review form. A combo has
 * everything on its card (docs/catalogs/SKILL.md → Combos).
 */
export const getSingleServices = (locale: Locale): Service[] => getServices(locale).filter((service) => !service.combo);

/** One consultation, or `undefined` for an unknown slug. */
export const getService = (locale: Locale, slug: string): Service | undefined =>
  getServices(locale).find((service) => service.slug === slug);

/** Every remedy, in display order, with its text in `locale`. */
export const getRemedies = (locale: Locale): Remedy[] => {
  const { items } = parseRemedies(remediesFiles[locale]);
  return remediesConfig.map((config) => ({
    ...config,
    ...requireText(items, config.id, `${locale}/remedies.json`),
  }));
};

/** Reviews approved in the dashboard (fetched before the build), or null while there are none. */
const approvedReviews = (): Review[] | null => {
  const rows = publishedChanges("reviews");
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const reviews = (rows as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    name: row.name,
    text: row.text,
    lang: row.lang,
    ...(row.service_slug ? { service: row.service_slug } : {}),
    ...(row.place ? { place: row.place } : {}),
    ...(Array.isArray(row.highlights) && row.highlights.length > 0 ? { highlights: row.highlights as string[] } : row.highlight ? { highlight: row.highlight } : {}),
    ...(row.booked ? { booked: true } : {}),
    ...(row.social_network && row.social_handle ? { social: { network: row.social_network, handle: row.social_handle } } : {}),
  }));
  return parseReviews({ reviews }).reviews;
};

/**
 * Approved reviews in order (the first is the featured story); the same in
 * every language (clients' own words). Once any review is approved in the
 * dashboard, those are the reviews; until then, `src/content/reviews.json`.
 * Sample placeholders are dropped from production builds, so they can never
 * reach the live site as real reviews. (`file` is for tests.)
 */
export const getReviews = (file?: unknown): Review[] => {
  const approved = file === undefined ? approvedReviews() : null;
  if (approved) return approved;
  const { reviews } = parseReviews(file ?? reviewsFile);
  return process.env.NEXT_PUBLIC_SITE_ENV === "production" ? reviews.filter((review) => !review.sample) : reviews;
};
