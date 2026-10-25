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
import type { Locale, Remedy, Review, Service, ServicesCatalog } from "@/types";
import { remediesCatalogSchema, reviewsFileSchema, servicesCatalogSchema } from "./schemas";

/**
 * Reads the shared catalogs (consultations, remedies, reviews) for one
 * language. Used by Server Components only — the JSON for all languages is
 * imported here, so never import this module into a client component.
 *
 * Invalid or missing text throws, which fails the build.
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

/** Filter labels and raw catalog for one language. */
export const getServicesCatalog = (locale: Locale): ServicesCatalog => parseServices(servicesFiles[locale]);

/** Every consultation, in display order, with its text in `locale`. */
export const getServices = (locale: Locale): Service[] => {
  const { items } = getServicesCatalog(locale);
  return servicesConfig.map((config) => ({
    ...config,
    ...requireText(items, config.slug, `${locale}/services.json`),
  }));
};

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

/**
 * Approved reviews, in file order (the first is the featured story). The same
 * in every language (clients' own words). Sample placeholders are dropped from
 * production builds, so they can never reach the live site as real reviews.
 */
export const getReviews = (file: unknown = reviewsFile): Review[] => {
  const { reviews } = parseReviews(file);
  return process.env.NEXT_PUBLIC_SITE_ENV === "production" ? reviews.filter((review) => !review.sample) : reviews;
};
