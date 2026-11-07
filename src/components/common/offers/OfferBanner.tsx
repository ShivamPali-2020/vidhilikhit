"use client";

import { ArrowRight, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useIsClient } from "@/hooks/use-is-client";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { fillTemplate } from "@/lib/format";
import { bannerOf } from "@/lib/offers/live";
import { discountWords, untilWords } from "@/lib/offers/words";
import type { Locale, OfferLabels } from "@/types";
import { Container } from "../Container";
import { LocalizedLink } from "../LocalizedLink";

/** The offer a visitor hid (by id): it stays hidden on this device; a new offer shows again. */
const HIDDEN_KEY = "vl-offer-hidden";

const savedHidden = (): string | null => {
  try {
    return window.localStorage.getItem(HIDDEN_KEY);
  } catch {
    // Storage blocked: show it.
    return null;
  }
};

/**
 * A slim strip at the very top of the header while Siddhesh advertises an
 * offer ("Diwali offer: ₹500 off on every consultation · until 9 November",
 * with its code for codes), linking to the consultations. The page moves
 * down by its height (`--offer-banner`, read by `<main>`), so nothing hides
 * behind it. Visitors can hide it.
 */
export function OfferBanner({ labels, locale }: { labels: OfferLabels; locale: Locale }) {
  const offer = bannerOf(useLiveOffers());
  const client = useIsClient();
  const [hiddenNow, setHiddenNow] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  const hidden = hiddenNow ?? (client ? savedHidden() : null);
  const shown = offer !== null && client && hidden !== offer.id;

  useEffect(() => {
    const root = document.documentElement;
    const element = strip.current;
    if (!shown || !element) return;
    const observer = new ResizeObserver(() => root.style.setProperty("--offer-banner", `${element.offsetHeight}px`));
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--offer-banner");
    };
  }, [shown]);

  if (!offer || !shown) return null;

  const hide = () => {
    try {
      window.localStorage.setItem(HIDDEN_KEY, offer.id);
    } catch {
      // Storage blocked: hidden until the next page.
    }
    setHiddenNow(offer.id);
  };

  const until = untilWords(offer.endsAt, labels, locale);
  const headline = fillTemplate(labels.banner, {
    offer: offer.name,
    discount: discountWords(offer.discount, labels, locale),
    scope: offer.services === null && offer.appliesTo === "all" ? labels.every : labels.some,
  });

  return (
    <div ref={strip} className="bg-primary text-on-primary motion-safe:animate-rise motion-safe:[animation-duration:400ms]">
      <Container className="flex items-center gap-2 py-2 text-[13px] sm:text-sm">
        <Sparkles className="size-4 shrink-0 opacity-80" aria-hidden />
        <LocalizedLink
          href="/services/"
          locale={locale}
          className="group min-w-0 flex-1 leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="font-semibold">{headline}</span>
          {until ? <span className="opacity-85"> · {until}</span> : null}
          {offer.code ? <span className="opacity-85"> · {fillTemplate(labels.code, { code: offer.code })}</span> : null}
          <span className="ml-2 hidden items-center gap-1 whitespace-nowrap font-semibold underline-offset-2 group-hover:underline sm:inline-flex">
            {labels.see}
            <ArrowRight className="size-3.5" aria-hidden />
          </span>
        </LocalizedLink>
        <button
          type="button"
          onClick={hide}
          aria-label={labels.close}
          className="-mr-1 shrink-0 rounded-full p-1.5 transition-colors hover:bg-on-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X className="size-4" aria-hidden />
        </button>
      </Container>
    </div>
  );
}
