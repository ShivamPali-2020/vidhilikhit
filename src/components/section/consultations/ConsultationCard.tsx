"use client";

import { ArrowRight, Check, ChevronDown, Clock, Crown, Layers, MessageCircle } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState } from "react";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { HowYouSave } from "@/components/common/offers/HowYouSave";
import { OfferBadge } from "@/components/common/offers/OfferBadge";
import { OfferPrice, type SaleView } from "@/components/common/offers/OfferPrice";
import { SaleBookLink } from "@/components/common/offers/SaleBookLink";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { useSale } from "@/hooks/use-live-offers";
import { cn } from "@/lib/utils/cn";
import type { Locale } from "@/types";
import type { ConsultationCardData, ConsultationLabels } from "./types";

type ConsultationCardProps = {
  card: ConsultationCardData;
  labels: ConsultationLabels;
  locale: Locale;
  /** A sale to show instead of the live one (the dashboard's offer preview); null shows none. */
  sale?: SaleView | null;
  /** "Have a plan? Book free" — opens the no-login plan-credit dialog for this consultation (only where a plan can cover it). */
  planTrigger?: string;
  onBookWithPlan?: () => void;
};

/**
 * One consultation: icon, name, summary, length and price, an expandable
 * "What you get" list, and Details / Book buttons. Lifts on hover. While an
 * offer covers it, a badge on its top edge says what it saves (`OfferBadge`).
 *
 * A combo looks like a small stack of cards in a gold-to-indigo frame: a
 * "Combo · 3-in-1" badge (and its ribbon), the consultations it covers as
 * chips, its Worth crossed out above the price, "You save" with "How you
 * save" (`HowYouSave`: its own saving and an offer on top), "What's
 * included", and Book only (no page of its own).
 */
export function ConsultationCard({ card, labels, locale, sale, planTrigger, onBookWithPlan }: ConsultationCardProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const live = useSale(card.slug);
  const shownSale = sale === undefined ? live : sale;
  const combo = card.combo;

  const article = (
    <article
      className={cn(
        "group relative flex h-full flex-col bg-surface p-6 transition duration-500",
        combo
          ? "rounded-[calc(1.5rem-2px)] bg-[radial-gradient(90%_60%_at_100%_0%,rgb(var(--c-accent)/0.10),transparent_70%)]"
          : "rounded-3xl border hover:-translate-y-1 hover:shadow-[0_24px_60px_-30px_rgb(var(--c-primary)/0.45)]",
        !combo && (card.featured ? "border-accent-ink/40" : "border-border"),
      )}
    >
      {/* The top edge holds one badge (a combo's ribbon and "featured" sit above its name, where they can wrap). */}
      {combo ? (
        <span className="absolute -top-3.5 left-6 inline-flex items-center gap-1.5 rounded-full bg-brand-indigo px-3 py-1 text-xs font-semibold text-brand-gold shadow-[0_6px_16px_-6px_rgb(22_0_59/0.6)] ring-1 ring-brand-gold/50">
          <Layers className="size-3.5" aria-hidden />
          {labels.combo.badge}
          <span aria-hidden className="h-3 w-px bg-brand-gold/40" />
          <span>{combo.inOne}</span>
        </span>
      ) : card.featured ? (
        <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">{labels.featured}</span>
      ) : null}
      <OfferBadge
        slug={card.slug}
        combo={Boolean(card.combo)}
        priceInr={card.priceInr}
        locale={locale}
        labels={labels.offers}
        sale={sale}
        className="absolute -top-3 right-6 max-w-[60%]"
      />

      <div className="flex items-start justify-between gap-4">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-subtle text-accent-ink ring-1 ring-border transition-transform duration-500 group-hover:rotate-6 group-hover:scale-105">
          <ServiceIcon name={card.icon} className="size-6" />
        </span>
        <p className="flex min-w-0 flex-col items-end text-right">
          <OfferPrice
            slug={card.slug}
            priceInr={card.priceInr}
            locale={locale}
            labels={labels.offers}
            align="end"
            sale={sale}
            worthInr={combo?.worthInr ?? null}
            className="block font-display text-3xl font-semibold leading-none text-fg"
          />
          <span className="mt-1.5 inline-flex items-center gap-1 text-sm text-muted">
            <Clock className="size-3.5" aria-hidden />
            {card.duration}
          </span>
          {combo ? (
            <span className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-accent-ink">
              <Layers className="size-3.5" aria-hidden />
              {combo.consultations}
            </span>
          ) : null}
        </p>
      </div>

      {combo && (combo.ribbon || card.featured) ? (
        <p className="mt-5 flex flex-wrap gap-1.5">
          {combo.ribbon ? <span className="max-w-full truncate rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">{combo.ribbon}</span> : null}
          {card.featured ? <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-ink">{labels.featured}</span> : null}
        </p>
      ) : null}
      <h3 className={cn("font-display text-2xl font-semibold leading-snug text-fg", combo && (combo.ribbon || card.featured) ? "mt-2" : "mt-5")}>
        {card.detailHref ? (
          <LocalizedLink
            href={card.detailHref}
            locale={locale}
            className="transition-colors hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {card.name}
          </LocalizedLink>
        ) : (
          card.name
        )}
      </h3>
      {combo ? (
        <HowYouSave slug={card.slug} priceInr={card.priceInr} worthInr={combo.worthInr} locale={locale} labels={labels.offers} sale={shownSale} className="mt-2" />
      ) : null}
      {combo && combo.parts.length > 0 ? (
        <div className="mt-3">
          <p className="sr-only">{labels.combo.parts}</p>
          <ul className="flex flex-wrap gap-1.5">
            {combo.parts.map((part) => (
              <li key={part} className="inline-flex max-w-full items-center gap-1 rounded-full border border-accent-ink/30 bg-accent/10 px-2.5 py-1 text-xs font-medium text-fg">
                <Check className="size-3 shrink-0 text-accent-ink" aria-hidden />
                <span className="truncate">{part}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-2 text-pretty leading-relaxed text-muted">{card.summary}</p>

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={listId}
        className="mt-4 inline-flex items-center gap-1.5 self-start rounded-full text-sm font-semibold text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {open ? labels.showLess : combo ? labels.combo.included : labels.whatYouGet}
        <ChevronDown className={cn("size-4 transition-transform duration-300", open && "rotate-180")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <m.ul
            id={listId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_SOFT }}
            className="overflow-hidden"
          >
            {card.includes.map((item) => (
              <li key={item} className="mt-2.5 flex gap-2 text-sm text-fg first:mt-3">
                <Check className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                {item}
              </li>
            ))}
          </m.ul>
        ) : null}
      </AnimatePresence>

      <div className="mt-auto flex gap-2 pt-6">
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
      {planTrigger && onBookWithPlan ? (
        <button
          type="button"
          onClick={onBookWithPlan}
          className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full px-1 text-xs font-semibold text-accent-ink underline-offset-2 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Crown className="size-3.5" aria-hidden />
          {planTrigger}
        </button>
      ) : null}
    </article>
  );

  if (!combo) return article;
  // A combo: a gold-to-indigo frame, with two cards peeking out below, like a small stack.
  return (
    <div className="group/combo relative h-full pb-3 transition duration-500 hover:-translate-y-1">
      <span aria-hidden className="absolute inset-x-6 bottom-0 top-6 rounded-3xl border border-accent-ink/25 bg-subtle/80" />
      <span aria-hidden className="absolute inset-x-3 bottom-1.5 top-3 rounded-3xl border border-accent-ink/30 bg-surface" />
      <div className="relative h-full rounded-3xl bg-gradient-to-br from-brand-gold via-accent-ink/40 to-brand-indigo p-[2px] shadow-[0_18px_50px_-30px_rgb(var(--c-accent)/0.7)] transition-shadow duration-500 group-hover/combo:shadow-[0_28px_70px_-30px_rgb(var(--c-accent)/0.8)]">
        <div className="h-full rounded-[calc(1.5rem-2px)] bg-surface">{article}</div>
      </div>
    </div>
  );
}
