"use client";

import type { ReactNode } from "react";
import { ButtonLink } from "@/components/common/Button";
import { SaleBookLink } from "@/components/common/offers/SaleBookLink";
import { cn } from "@/lib/utils/cn";
import type { Locale, ToolBooking } from "@/types";

type ToolBookCardProps = {
  /** The heading: the visitor's name and result when there is one ("Asha, what does your Rahu Mahadasha hold?"), else the page's own. */
  title: string;
  text: string;
  label: string;
  /** The page's own link, used when there's no consultation to book (`booking` null). */
  href: string;
  /** The consultation it books, the way the site books today (`toolBooking()`). */
  booking: ToolBooking | null;
  locale: Locale;
  /** `stacked`: in a grid column (Kundli); `wide`: a full-width row. */
  layout?: "stacked" | "wide";
  /** A quiet line under the text (an "Ask Siddhesh" nudge). */
  children?: ReactNode;
};

/**
 * The indigo card under a free tool's result (docs/sections/kundli-tool/SKILL.md
 * → Nudges). Its heading speaks to the visitor's own result, and its button
 * books the consultation the card is about: the booking page with online
 * booking, else WhatsApp with the consultation already named (and any sale's
 * price), carrying the website code like every booking chat.
 */
export function ToolBookCard({ title, text, label, href, booking, locale, layout = "stacked", children }: ToolBookCardProps) {
  const button = booking ? (
    <SaleBookLink href={booking.href} sale={booking.sale} locale={locale} className="bg-brand-gold text-brand-indigo shadow-none">
      {label}
    </SaleBookLink>
  ) : (
    <ButtonLink href={href} locale={locale} className="bg-brand-gold text-brand-indigo shadow-none">
      {label}
    </ButtonLink>
  );
  return (
    <div className={cn("rounded-[2rem] bg-brand-indigo p-6 text-brand-ivory md:p-8", layout === "wide" && "md:flex md:items-center md:justify-between md:gap-8")}>
      <div>
        <h3 className="text-balance break-words font-display text-2xl font-semibold">{title}</h3>
        <p className={cn("text-brand-lavender", layout === "wide" ? "mt-2" : "mt-3")}>{text}</p>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
      <div className={cn("shrink-0", layout === "wide" ? "mt-6 md:mt-0" : "mt-6")}>{button}</div>
    </div>
  );
}
