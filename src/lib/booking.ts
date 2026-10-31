import { isFeatureOn } from "@/config/features.config";
import { siteConfig } from "@/config/site.config";
import type { Locale, Service, UiDictionary } from "@/types";
import { fillTemplate, formatInr } from "./format";

/** WhatsApp chat with Siddhesh, optionally with a message already typed. */
export const whatsappHref = (message?: string): string => {
  const base = `https://wa.me/${siteConfig.contact.whatsapp}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
};

/** "25 min" / "25 मिनट" / "25 मिनिटे". */
export const formatDuration = (minutes: number, dict: UiDictionary): string =>
  fillTemplate(dict.services.duration, { minutes });

/**
 * Where a consultation's "Book" button goes. Until online booking is switched
 * on (Phase 4, feature `booking`), it opens WhatsApp with a message naming the
 * consultation, its length and its price.
 */
export const serviceBookingHref = (service: Service, locale: Locale, dict: UiDictionary): string =>
  isFeatureOn("booking")
    ? `/book/${service.slug}/`
    : whatsappHref(
        fillTemplate(dict.booking.whatsappMessage, {
          service: service.name,
          duration: formatDuration(service.durationMinutes, dict),
          price: formatInr(service.priceInr, locale),
        }),
      );

/** The consultation buttons' label: "Book now" with online booking, "Book on WhatsApp" until then. */
export const serviceBookingLabel = (dict: UiDictionary): string =>
  isFeatureOn("booking") ? dict.services.bookOnline : dict.services.book;
