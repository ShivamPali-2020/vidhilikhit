import { comboChecklist, formatDuration, serviceBookingHref } from "@/lib/booking";
import { serviceSlugOf } from "@/lib/nudges";
import type { Locale, ToolBooking, UiDictionary } from "@/types";
import { getService } from "./get-catalog";

/**
 * Where a free tool's result card books (docs/sections/kundli-tool/SKILL.md
 * → Nudges): the consultation its link names (`/services/<slug>/`), booked
 * the way the site books today (the booking page, or WhatsApp with the
 * consultation, its price and any sale). Null when the link names no
 * consultation or it is hidden, so the card keeps its plain link.
 * Server Components only (it reads the catalog).
 */
export const toolBooking = (href: string, locale: Locale, dict: UiDictionary): ToolBooking | null => {
  const slug = serviceSlugOf(href);
  const service = slug ? getService(locale, slug) : undefined;
  if (!service) return null;
  const extra = comboChecklist(service, locale, dict);
  return {
    href: serviceBookingHref(service, locale, dict),
    sale: {
      slug: service.slug,
      priceInr: service.priceInr,
      service: service.name,
      duration: formatDuration(service.durationMinutes, dict),
      template: dict.booking.whatsappOffer,
      free: dict.offers.free,
      locale,
      ...(extra ? { extra } : {}),
    },
  };
};
