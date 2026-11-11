import servicesEn from "@/content/en/services.json";
import servicesHi from "@/content/hi/services.json";
import servicesMr from "@/content/mr/services.json";
import { i18nConfig } from "@/config/i18n.config";
import { servicesConfig } from "@/config/services.config";
import { applyServiceChanges, type LiveService, type ServiceOverride, type ServicesDoc } from "@/lib/catalog/service-overrides";
import { diffPatch, mergePatch } from "@/lib/content/patch";
import type { Locale, ServicesCatalog, ServiceText } from "@/types";

/**
 * The Services pages' drafts: consultations as the dashboard edits them (the
 * seed with the saved changes laid over it), and back to the smallest change
 * documents to save (`services`, `services:<lang>` in the content store).
 */

/** Content store keys the Services pages edit. */
export const SERVICES_KEY = "services";
export const textKey = (locale: Locale) => `services:${locale}`;
export const SERVICE_KEYS = [SERVICES_KEY, ...i18nConfig.locales.map(textKey)];

const SEED_TEXT: Record<Locale, ServicesCatalog> = { en: servicesEn, hi: servicesHi, mr: servicesMr };

/** The consultations with saved changes (hidden ones included, in order). */
export const servicesFrom = (draft: unknown): LiveService[] => applyServiceChanges(servicesConfig, draft);

/** One language's consultation words with saved changes. */
export const textsFrom = (locale: Locale, draft: unknown): ServicesCatalog => mergePatch(SEED_TEXT[locale], draft);

/** Whether a slug is one of the consultations the site started with (it can't be removed or renamed). */
export const isSeeded = (slug: string): boolean => servicesConfig.some((service) => service.slug === slug);

const sameList = (a: readonly string[] | undefined, b: readonly string[] | undefined) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());

/** The smallest `services` document that turns the seed into `list` (order, changed fields, new ones). */
export const servicesDoc = (list: LiveService[]): ServicesDoc => {
  const items: Record<string, ServiceOverride> = {};
  for (const service of list) {
    const seed = servicesConfig.find((item) => item.slug === service.slug);
    if (!seed) {
      items[service.slug] = {
        priceInr: service.priceInr,
        durationMinutes: service.durationMinutes,
        categories: [...service.categories],
        icon: service.icon,
        asks: service.asks,
        ...(service.featured ? { featured: true } : {}),
        ...(service.hidden ? { hidden: true } : {}),
        ...(service.combo ? { combo: service.combo } : {}),
        ...(!service.combo && service.questions?.length ? { questions: service.questions } : {}),
      };
      continue;
    }
    const change: ServiceOverride = {};
    if (service.priceInr !== seed.priceInr) change.priceInr = service.priceInr;
    if (service.durationMinutes !== seed.durationMinutes) change.durationMinutes = service.durationMinutes;
    if (!sameList(service.categories, seed.categories)) change.categories = [...service.categories];
    if (service.icon !== seed.icon) change.icon = service.icon;
    if (service.asks !== seed.asks) change.asks = service.asks;
    if (Boolean(service.featured) !== Boolean("featured" in seed && seed.featured)) change.featured = Boolean(service.featured);
    if (service.hidden) change.hidden = true;
    // The seed has no extra questions, so any are a change.
    if (service.questions?.length) change.questions = service.questions;
    if (Object.keys(change).length > 0) items[service.slug] = change;
  }
  const order = list.map((service) => service.slug);
  const natural = applyServiceChanges(servicesConfig, { items }).map((service) => service.slug);
  return {
    ...(JSON.stringify(order) === JSON.stringify(natural) ? {} : { order }),
    ...(Object.keys(items).length > 0 ? { items } : {}),
  };
};

/** The smallest words document for one language (`services:<lang>`). */
export const textsDoc = (locale: Locale, catalog: ServicesCatalog): Record<string, unknown> =>
  (diffPatch(SEED_TEXT[locale], catalog) as Record<string, unknown> | undefined) ?? {};

/** Empty words for a new consultation. */
export const emptyText = (): ServiceText => ({ name: "", summary: "", description: [""], includes: [""], keepReady: [""] });

/** Empty words for a new combo: a name, a short description and what's included (no page of its own, so no paragraphs or "Keep ready"). */
export const emptyComboText = (): ServiceText => ({ name: "", summary: "", description: [], includes: [""], keepReady: [] });

/** A web address from an English name: "Numerology Reading" → "numerology-reading". */
export const slugFrom = (name: string): string =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 60);
