import { bookingAsks, serviceCategories, serviceIcons } from "../../config/services.config.ts";
import type { BookingAsks, ComboConfig, ComboFormItem, ServiceCategory, ServiceConfig, ServiceIconName } from "../../types/service.ts";
import { cleanCombo, cleanForm } from "../combos/combo.ts";

/**
 * Consultation changes from the dashboard (content store key `services`) laid
 * over `services.config.ts`: prices, lengths, order, visibility, featured,
 * life areas, what the form asks for, and new consultations and combos
 * (`combo`: only on ones added here, never on the seed's). Every field is
 * checked; anything that doesn't make sense is ignored, so a bad edit can't
 * break the site or the price the backend charges.
 *
 * Pure and self-contained (relative imports only): the website, its build and
 * the backend all use it.
 */

/** Changes to one consultation (all optional), or a whole new one. */
export type ServiceOverride = {
  durationMinutes?: number;
  priceInr?: number;
  categories?: ServiceCategory[];
  icon?: ServiceIconName;
  featured?: boolean;
  asks?: BookingAsks;
  /** Hidden from the site and not bookable (bookings already made stay). */
  hidden?: boolean;
  /** A combo (only on consultations added in the dashboard). */
  combo?: ComboConfig;
  /** A single consultation's extra questions after its built-in form (an empty list removes them). */
  questions?: ComboFormItem[];
};

/** The `services` document. */
export type ServicesDoc = {
  /** Slugs in display order; any not listed follow in their usual order. */
  order?: string[];
  items?: Record<string, ServiceOverride>;
};

/** A consultation as the site and the backend use it once changes are applied. */
export type LiveService = ServiceConfig & { hidden: boolean };

/** Prices and lengths the dashboard accepts. */
export const SERVICE_LIMITS = { minPrice: 1, maxPrice: 1_000_000, minMinutes: 5, maxMinutes: 240 } as const;

/** A new consultation's address: lowercase words joined by hyphens. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const wholeBetween = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === "string" && (list as readonly string[]).includes(value);

/** One consultation's changes with anything invalid left out. */
const cleanOverride = (raw: unknown): ServiceOverride => {
  if (!isObject(raw)) return {};
  const override: ServiceOverride = {};
  if (wholeBetween(raw.durationMinutes, SERVICE_LIMITS.minMinutes, SERVICE_LIMITS.maxMinutes)) override.durationMinutes = raw.durationMinutes;
  if (wholeBetween(raw.priceInr, SERVICE_LIMITS.minPrice, SERVICE_LIMITS.maxPrice)) override.priceInr = raw.priceInr;
  if (Array.isArray(raw.categories)) {
    const categories = raw.categories.filter((item): item is ServiceCategory => oneOf(serviceCategories, item));
    if (categories.length > 0) override.categories = [...new Set(categories)];
  }
  if (oneOf(serviceIcons, raw.icon)) override.icon = raw.icon;
  if (typeof raw.featured === "boolean") override.featured = raw.featured;
  if (oneOf(bookingAsks, raw.asks)) override.asks = raw.asks;
  if (typeof raw.hidden === "boolean") override.hidden = raw.hidden;
  const combo = cleanCombo(raw.combo);
  if (combo) override.combo = combo;
  // A combo's own form is all it asks; extra questions are for single consultations.
  else if (Array.isArray(raw.questions)) override.questions = cleanForm(raw.questions);
  return override;
};

/** The `services` document with anything invalid left out. */
export const cleanServicesDoc = (raw: unknown): ServicesDoc => {
  if (!isObject(raw)) return {};
  const doc: ServicesDoc = {};
  if (Array.isArray(raw.order)) doc.order = raw.order.filter((slug): slug is string => typeof slug === "string" && SLUG.test(slug));
  if (isObject(raw.items)) {
    doc.items = Object.fromEntries(
      Object.entries(raw.items)
        .filter(([slug]) => SLUG.test(slug) && slug.length <= 80)
        .map(([slug, value]) => [slug, cleanOverride(value)]),
    );
  }
  return doc;
};

/** A new consultation has every field it needs (a combo's form type is its own form, so `asks` doesn't matter for it). */
const complete = (slug: string, override: ServiceOverride): ServiceConfig | null => {
  const asks = override.asks ?? (override.combo ? "question" : undefined);
  return override.durationMinutes !== undefined && override.priceInr !== undefined && override.categories && override.icon && asks
    ? {
        slug,
        durationMinutes: override.durationMinutes,
        priceInr: override.priceInr,
        categories: override.categories,
        icon: override.icon,
        asks,
        ...(override.featured ? { featured: true } : {}),
        ...(override.combo ? { combo: override.combo } : {}),
        ...(!override.combo && override.questions?.length ? { questions: override.questions } : {}),
      }
    : null;
};

/**
 * Every consultation with the changes applied, in display order, hidden ones
 * included (marked `hidden`). New consultations missing a field are left out.
 */
export const applyServiceChanges = (base: readonly ServiceConfig[], raw: unknown): LiveService[] => {
  const doc = cleanServicesDoc(raw);
  const items = doc.items ?? {};
  const known = base.map((service): LiveService => {
    const { hidden = false, ...change } = items[service.slug] ?? {};
    // The seed's consultations are never combos.
    delete change.combo;
    const live: LiveService = { ...service, ...change, hidden };
    if (!live.questions?.length) delete live.questions;
    return live;
  });
  const added = Object.entries(items)
    .filter(([slug]) => !base.some((service) => service.slug === slug))
    .flatMap(([slug, override]): LiveService[] => {
      const service = complete(slug, override);
      return service ? [{ ...service, hidden: override.hidden ?? false }] : [];
    });
  const all = [...known, ...added];
  const order = doc.order ?? [];
  const rank = (slug: string) => {
    const index = order.indexOf(slug);
    return index === -1 ? order.length + all.findIndex((service) => service.slug === slug) : index;
  };
  return all.sort((a, b) => rank(a.slug) - rank(b.slug));
};
