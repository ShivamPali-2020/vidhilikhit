import { servicesConfig } from "../../../src/config/services.config.ts";
import servicesEn from "../../../src/content/en/services.json" with { type: "json" };
import servicesHi from "../../../src/content/hi/services.json" with { type: "json" };
import servicesMr from "../../../src/content/mr/services.json" with { type: "json" };
import { applyServiceChanges, type LiveService } from "../../../src/lib/catalog/service-overrides.ts";
import { bookingModeOf } from "../../../src/lib/content/booking-mode.ts";
import { isPlainObject } from "../../../src/lib/content/patch.ts";
import type { BookingLocale, ServiceNames } from "./emails/booking-emails.ts";
import { EMAIL_BRAND } from "./emails/brand.ts";
import type { Db } from "./supabase.ts";

const SEED_NAMES: ServiceNames = {
  en: Object.fromEntries(Object.entries(servicesEn.items).map(([slug, text]) => [slug, text.name])),
  hi: Object.fromEntries(Object.entries(servicesHi.items).map(([slug, text]) => [slug, text.name])),
  mr: Object.fromEntries(Object.entries(servicesMr.items).map(([slug, text]) => [slug, text.name])),
};

/**
 * What's live from the dashboard's content store (`site_content.published`),
 * read with the secret key: the consultations (so the backend charges the
 * published price and refuses hidden ones), their names, how clients book,
 * and the WhatsApp number. If the store
 * can't be read, the repo's seed applies, so bookings keep working.
 */
export const createContent = (db: Db) => {
  const published = async (keys: string[]): Promise<Record<string, unknown>> => {
    try {
      const list = keys.map((key) => `"${key}"`).join(",");
      const rows = await db.select<{ key: string; published: unknown }>(`site_content?select=key,published&key=in.(${encodeURIComponent(list)})`);
      return Object.fromEntries(rows.map((row) => [row.key, row.published]));
    } catch (error) {
      console.error("content store not readable; using the seed", error);
      return {};
    }
  };

  return {
    /** Every consultation with published changes (hidden ones marked). */
    services: async (): Promise<LiveService[]> => applyServiceChanges(servicesConfig, (await published(["services"])).services),

    /** Consultation names in each language, published edits first, else the seed, else English. */
    serviceNames: async (): Promise<ServiceNames> => {
      const docs = await published(["services:en", "services:hi", "services:mr"]);
      const namesIn = (locale: BookingLocale): Record<string, string> => {
        const items = (docs[`services:${locale}`] as { items?: unknown } | undefined)?.items;
        const edited = isPlainObject(items)
          ? Object.fromEntries(
              Object.entries(items).flatMap(([slug, text]) =>
                isPlainObject(text) && typeof text.name === "string" && text.name.trim() ? [[slug, text.name.trim()]] : [],
              ),
            )
          : {};
        return { ...SEED_NAMES[locale], ...edited };
      };
      const en = namesIn("en");
      return { en, hi: { ...en, ...namesIn("hi") }, mr: { ...en, ...namesIn("mr") } };
    },

    /**
     * How clients book, as published (Settings → How clients book): with
     * WhatsApp, new online orders and payment links are refused. Before an
     * owner first chooses, online (the website's build variable decides what it shows).
     */
    bookingMode: async (): Promise<"whatsapp" | "online"> => bookingModeOf((await published(["booking"])).booking) ?? "online",

    /** The WhatsApp number on the website now (digits with the country code): the published business details, else the brand's. */
    whatsapp: async (): Promise<string> => {
      const site = (await published(["site"])).site;
      const number = isPlainObject(site) && isPlainObject(site.contact) ? site.contact.whatsapp : undefined;
      return typeof number === "string" && /^\+[1-9]\d{6,14}$/.test(number) ? number.slice(1) : EMAIL_BRAND.whatsapp;
    },
  };
};

export type Content = ReturnType<typeof createContent>;
