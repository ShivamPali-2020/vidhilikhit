"use client";

import { ArrowRight, Check, ChevronDown, Clock, Layers, MessageCircle } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState } from "react";
import { ButtonLink } from "@/components/common/Button";
import { EASE_OUT_SOFT, inViewOnce, riseVariants, staggerVariants } from "@/components/common/motion/presets";
import { OfferBadge } from "@/components/common/offers/OfferBadge";
import { OfferPrice } from "@/components/common/offers/OfferPrice";
import { SaleBookLink } from "@/components/common/offers/SaleBookLink";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { cn } from "@/lib/utils/cn";
import type { Locale } from "@/types";
import type { ConsultationCardData, ConsultationLabels } from "./types";

type RowProps = {
  card: ConsultationCardData;
  labels: ConsultationLabels;
  locale: Locale;
  open: boolean;
  onToggle: () => void;
};

/**
 * One consultation as a compact row: icon, name, price, length, its offer
 * badge while one covers it, and its summary in two lines. Tapping anywhere on it opens the full summary, "What
 * you get" and the Details / Book buttons.
 */
function ConsultationRow({ card, labels, locale, open, onToggle }: RowProps) {
  const panelId = useId();
  return (
    <article
      className={cn(
        "rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-300",
        open
          ? "border-primary/40 shadow-[0_18px_40px_-28px_rgb(var(--c-primary)/0.6)]"
          : card.featured || card.combo
            ? "border-accent-ink/40"
            : "border-border",
      )}
    >
      <div className="relative flex items-start gap-3 p-3.5">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl transition-colors duration-300",
            open ? "bg-primary text-on-primary" : "bg-subtle text-accent-ink ring-1 ring-border",
          )}
        >
          <ServiceIcon name={card.icon} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 font-display text-lg font-semibold leading-snug text-fg">
              {/* Stretched over the whole row, so a tap anywhere on it opens it. */}
              <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                aria-controls={panelId}
                className="text-left after:absolute after:inset-0 after:z-10 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent"
              >
                {card.name}
              </button>
            </h3>
            <span className="flex max-w-[45%] shrink-0 justify-end pt-0.5 text-right">
              <OfferPrice
                slug={card.slug}
                priceInr={card.priceInr}
                locale={locale}
                labels={labels.offers}
                layout="inline"
                className="font-display text-lg font-semibold leading-snug text-fg"
              />
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden />
                {card.duration}
              </span>
              {card.combo ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-indigo px-2 py-0.5 text-[11px] font-semibold text-brand-gold">
                  <Layers className="size-3" aria-hidden />
                  {labels.combo.badge} · {card.combo.consultations}
                </span>
              ) : null}
              {card.featured ? (
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">{labels.featured}</span>
              ) : null}
              <OfferBadge slug={card.slug} combo={Boolean(card.combo)} priceInr={card.priceInr} locale={locale} labels={labels.offers} className="px-2 py-0.5 text-[11px]" />
            </p>
            <ChevronDown
              className={cn("size-4 shrink-0 text-accent-ink transition-transform duration-300", open && "rotate-180")}
              aria-hidden
            />
          </div>
          <p className={cn("mt-2 text-pretty text-sm leading-relaxed text-muted", !open && "line-clamp-2")}>{card.summary}</p>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <m.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_SOFT }}
            className="overflow-hidden"
          >
            <div className="px-3.5 pb-4">
              {card.combo?.worth && card.combo.save ? (
                <p className="mb-2 flex flex-wrap items-center gap-2 pl-14 text-sm">
                  <span className="text-muted">{card.combo.worth}</span>
                  <span className="rounded-full bg-emerald-600/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">{card.combo.save}</span>
                </p>
              ) : null}
              <p className="pl-14 text-sm font-semibold text-fg">{card.combo ? labels.combo.included : labels.whatYouGet}</p>
              <ul className="pl-14">
                {card.includes.map((item) => (
                  <li key={item} className="mt-2 flex gap-2 text-sm text-fg">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex gap-2">
                {card.detailHref ? (
                  <ButtonLink href={card.detailHref} locale={locale} variant="secondary" className="flex-1">
                    {labels.details}
                  </ButtonLink>
                ) : null}
                <SaleBookLink
                  href={card.bookHref}
                  locale={locale}
                  className="flex-1"
                  aria-label={`${labels.book}: ${card.name}`}
                  sale={{
                    slug: card.slug,
                    priceInr: card.priceInr,
                    service: card.name,
                    duration: card.duration,
                    template: labels.whatsappOffer,
                    free: labels.offers.free,
                    locale,
                    extra: card.whatsappExtra,
                  }}
                >
                  {/* WhatsApp icon while booking happens there (Phase 1); an arrow once online booking is on. */}
                  {card.bookHref.startsWith("https://") ? <MessageCircle className="size-4" aria-hidden /> : null}
                  {labels.bookShort}
                  {card.bookHref.startsWith("/") ? <ArrowRight className="size-4" aria-hidden /> : null}
                </SaleBookLink>
              </div>
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

type ConsultationMenuProps = {
  cards: ConsultationCardData[];
  labels: ConsultationLabels;
  locale: Locale;
  className?: string;
};

/**
 * The consultations on a phone (home): every one at once as a compact menu
 * instead of a sideways row of big cards. One row opens at a time.
 */
export function ConsultationMenu({ cards, labels, locale, className }: ConsultationMenuProps) {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  return (
    <m.ul
      variants={staggerVariants(0.05)}
      initial="hidden"
      whileInView="visible"
      viewport={{ ...inViewOnce, amount: "some" }}
      className={cn("space-y-2.5", className)}
    >
      {cards.map((card) => (
        <m.li key={card.slug} variants={riseVariants}>
          <ConsultationRow
            card={card}
            labels={labels}
            locale={locale}
            open={openSlug === card.slug}
            onToggle={() => setOpenSlug((slug) => (slug === card.slug ? null : card.slug))}
          />
        </m.li>
      ))}
    </m.ul>
  );
}
