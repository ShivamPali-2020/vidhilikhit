"use client";

import { Loader2, Sparkles, Tag, X } from "lucide-react";
import { useId, useState } from "react";
import { fillTemplate, formatPaise } from "@/lib/format";
import { untilWords } from "@/lib/offers/words";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels, OfferQuote } from "@/types";
import type { BookingContent } from "./booking.schema";

type PayOfferProps = {
  /** The backend's quote; null while it's asked for, or when it couldn't be (the regular price then). */
  quote: OfferQuote | null;
  pricePaise: number;
  /** The code sent with the quote ("" for none), and whether its answer is still coming. */
  code: string;
  checking: boolean;
  /** Opens with the code box showing (a code came with the link). */
  startOpen: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
  labels: BookingContent["pay"];
  offerLabels: OfferLabels;
  locale: Locale;
  /** A combo: what its consultations are worth (paise) and how many there are, shown above its price when the Worth is higher (the price ladder). */
  combo?: { worthPaise: number | null; consultations: number } | null;
};

/**
 * The pay step's price: the consultation's price, the offer that applies (a
 * sale, the client's own offer, or their code) and the total, with the offer
 * code box. The backend works out every figure; the order is made for this
 * total.
 */
export function PayOffer({ quote, pricePaise, code, checking, startOpen, onApply, onRemove, labels: p, offerLabels, locale, combo }: PayOfferProps) {
  const [open, setOpen] = useState(startOpen || code !== "");
  const [draft, setDraft] = useState(code);
  const inputId = useId();
  const messageId = useId();

  const offer = quote?.offer ?? null;
  const total = quote ? quote.payPaise : pricePaise;
  const status = quote?.code?.status ?? null;
  const applied = code !== "" && status === "applied";
  const problem = code !== "" && !checking && status !== null && status !== "applied" ? p.code.statuses[status] : null;
  const until = offer ? untilWords(offer.endsAt, offerLabels, locale) : null;
  const listPaise = quote?.pricePaise ?? pricePaise;
  // A combo's Worth (only above its price) heads the receipt: Worth → combo price → offer → total.
  const worthPaise = combo?.worthPaise && combo.worthPaise > listPaise ? combo.worthPaise : null;
  const savedPaise = (worthPaise ? worthPaise - listPaise : 0) + (quote?.discountPaise ?? 0);

  return (
    <div className="rounded-2xl border border-border bg-subtle/50 p-4 sm:p-5">
      <dl className="space-y-2.5 text-sm">
        {worthPaise && combo ? (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">{fillTemplate(p.lines.worth, { count: combo.consultations })}</dt>
            <dd className="tabular-nums text-muted line-through">{formatPaise(worthPaise, locale)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between gap-4">
          <dt className={worthPaise ? "text-emerald-800 dark:text-emerald-300" : "text-muted"}>
            {worthPaise ? (
              <span className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="size-3.5 shrink-0" aria-hidden />
                {p.lines.comboPrice}
              </span>
            ) : (
              p.lines.price
            )}
          </dt>
          <dd className="flex items-baseline gap-2 tabular-nums">
            {worthPaise ? <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">−{formatPaise(worthPaise - listPaise, locale)}</span> : null}
            <span className={cn(offer ? "text-muted line-through" : "text-fg", worthPaise && !offer && "font-semibold")}>{formatPaise(listPaise, locale)}</span>
          </dd>
        </div>
        {offer && quote ? (
          <div className="flex items-start justify-between gap-4 motion-safe:animate-rise motion-safe:[animation-duration:300ms]">
            <dt className="min-w-0 text-emerald-800 dark:text-emerald-300">
              <span className="flex items-start gap-1.5 font-semibold">
                <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span className="min-w-0">
                  {offer.name}
                  {offer.personal ? <span className="font-normal"> · {p.lines.forYou}</span> : null}
                </span>
              </span>
              {until ? <span className="mt-0.5 block pl-5 text-xs text-muted">{until}</span> : null}
            </dt>
            <dd className="shrink-0 font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">−{formatPaise(quote.discountPaise, locale)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between gap-4 border-t border-border pt-2.5">
          <dt className="font-semibold text-fg">{p.lines.total}</dt>
          <dd className="font-display text-2xl font-semibold tabular-nums text-fg">
            {checking && !quote ? <Loader2 className="size-5 animate-spin text-muted" aria-label={p.code.checking} /> : total === 0 ? p.lines.free : formatPaise(total, locale)}
          </dd>
        </div>
        {savedPaise > 0 ? (
          <div key={savedPaise} role="status" className="flex justify-end motion-safe:animate-rise motion-safe:[animation-duration:350ms]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <Sparkles className="size-3.5" aria-hidden />
              {fillTemplate(p.lines.save, { amount: formatPaise(savedPaise, locale) })}
            </span>
          </div>
        ) : null}
      </dl>

      <div className="mt-4 border-t border-border pt-4">
        {applied ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/10 px-3 py-1 font-semibold text-emerald-800 dark:text-emerald-300">
              <Tag className="size-3.5" aria-hidden />
              {fillTemplate(p.code.applied, { code })}
            </span>
            <button
              type="button"
              onClick={() => {
                setDraft("");
                onRemove();
              }}
              disabled={checking}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
            >
              <X className="size-3.5" aria-hidden />
              {p.code.remove}
            </button>
          </p>
        ) : open ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) onApply(draft.trim());
            }}
          >
            <label htmlFor={inputId} className="text-sm font-medium text-fg">
              {p.code.label}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id={inputId}
                value={draft}
                onChange={(event) => setDraft(event.target.value.toUpperCase().slice(0, 20))}
                placeholder={p.code.placeholder}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={problem !== null && status !== "better_offer_applied"}
                aria-describedby={problem ? messageId : undefined}
                className="h-11 min-w-0 flex-1 rounded-full border border-border bg-bg px-4 text-base uppercase tracking-wide text-fg placeholder:normal-case placeholder:tracking-normal placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
              />
              <button
                type="submit"
                disabled={checking || !draft.trim()}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
              >
                {checking && code !== "" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {checking && code !== "" ? p.code.checking : p.code.apply}
              </button>
            </div>
            {problem ? (
              <p
                id={messageId}
                role="status"
                className={cn(
                  "mt-2 text-xs",
                  status === "better_offer_applied" ? "text-muted" : "text-rose-700 dark:text-rose-300",
                )}
              >
                {problem}
              </p>
            ) : null}
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full text-sm font-semibold text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Tag className="size-4" aria-hidden />
            {p.code.toggle}
          </button>
        )}
      </div>
    </div>
  );
}
