"use client";

import type { ComponentProps } from "react";
import { ButtonLink } from "@/components/common/Button";
import { useSale } from "@/hooks/use-live-offers";
import { whatsappHref } from "@/lib/booking";
import { BOOKING_CHAT } from "@/lib/insights/journey";
import { fillTemplate, formatInr, formatPaise } from "@/lib/format";
import type { Locale } from "@/types";

type SaleBookLinkProps = ComponentProps<typeof ButtonLink> & {
  /**
   * For a "Book on WhatsApp" link: the consultation, so that while a sale
   * runs the message names the offer and its price (`ui.json` →
   * `booking.whatsappOffer`).
   */
  sale: { slug: string; priceInr: number; service: string; duration: string; template: string; free: string; locale: Locale; extra?: string };
};

/** A consultation's Book button; on WhatsApp during a sale, its message asks for the offer price. */
export function SaleBookLink({ sale: info, href, ...props }: SaleBookLinkProps) {
  const sale = useSale(info.slug);
  const message =
    sale && href.startsWith("https://")
      ? fillTemplate(info.template, {
          service: info.service,
          duration: info.duration,
          offer: sale.offer.name,
          price: sale.pricePaise === 0 ? info.free : formatPaise(sale.pricePaise, info.locale),
          was: formatInr(info.priceInr, info.locale),
        })
      : null;
  // A combo's message ends with the details to send; on WhatsApp, the website code (BOOKING_CHAT) last of all.
  return <ButtonLink href={message ? whatsappHref(info.extra ? `${message} ${info.extra}` : message) : href} {...BOOKING_CHAT} {...props} />;
}
