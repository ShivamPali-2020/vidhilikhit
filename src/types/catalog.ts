/**
 * Types for the catalogs several pages share: consultations (services)
 * and reviews.
 *
 * Numbers that are the same in every language (price, duration, categories)
 * live in `src/config/*.config.ts`; the words live in
 * `src/content/<lang>/services.json`. See `docs/catalogs/SKILL.md`.
 */
import type { Review, ServicesCatalog, ServiceText } from "@/lib/catalog/schemas";
import type { ServiceConfig } from "./service";

/** A consultation with its text in one language. */
export type Service = ServiceConfig & ServiceText;

export type { Review, ServicesCatalog, ServiceText };
