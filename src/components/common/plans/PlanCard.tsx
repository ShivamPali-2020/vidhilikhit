import { CalendarClock, Check, Crown } from "lucide-react";
import type { ReactNode } from "react";
import { fillTemplate, formatPaise } from "@/lib/format";
import { priceLadder } from "@/lib/offers/ladder";
import { totalCredits } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels, PlanLabels, PlanLine, PlanValidity } from "@/types";
import { planCountText, planLineText, planValidityText } from "./plan-text";

type PlanCardProps = {
  name: string;
  description?: string;
  ribbon?: string;
  pricePaise: number;
  /** Its credits at today's prices (`planWorthPaise`): crossed out above the price when higher. */
  worthPaise: number | null;
  validity: PlanValidity;
  lines: readonly PlanLine[];
  /** A sale running on the plan now (its name and what it takes off the price); shown as an extra step down to what they pay. */
  offer?: { label: string; offPaise: number } | null;
  /** Consultation names in the card's language, by slug. */
  names: Record<string, string>;
  labels: PlanLabels;
  offerLabels: OfferLabels;
  locale: Locale;
  /** The card's button (Get this plan, Give it…), when it has one. */
  action?: ReactNode;
  className?: string;
};

/**
 * A plan as clients see it (the website, their account, the dashboard's
 * preview): a gold-framed card with a crown, its name and ribbon, the price
 * ladder (Worth crossed out, the price, "You save"), how long it lasts, the
 * price per session, and each line of consultations.
 */
export function PlanCard({ name, description, ribbon, pricePaise, worthPaise, offer, validity, lines, names, labels, offerLabels, locale, action, className }: PlanCardProps) {
  const ladder = priceLadder({ pricePaise, worthPaise, offer: offer ? { label: offer.label, offPaise: offer.offPaise } : null });
  const count = totalCredits(lines);
  return (
    <div className={cn("relative rounded-[1.75rem] bg-gradient-to-br from-brand-gold via-accent-ink/50 to-brand-indigo p-[2px] shadow-[0_24px_60px_-34px_rgb(var(--c-accent)/0.9)]", className)}>
      <article className="relative flex h-full flex-col overflow-hidden rounded-[calc(1.75rem-2px)] bg-surface p-5 sm:p-6">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[radial-gradient(circle,rgb(var(--c-accent)/0.22),transparent_70%)]" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-indigo px-2.5 py-1 text-xs font-semibold text-brand-gold ring-1 ring-brand-gold/40">
              <Crown className="size-3.5" aria-hidden />
              {labels.badge}
            </span>
            {ribbon ? <span className="ml-2 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-on-accent">{ribbon}</span> : null}
            <h3 className="mt-3 text-balance font-display text-2xl font-semibold leading-snug text-fg">{name}</h3>
          </div>
          <p className="shrink-0 text-right">
            {ladder.topPaise !== null ? (
              <s className="block text-sm text-muted">
                <span className="sr-only">{offerLabels.worth}: </span>
                {formatPaise(ladder.topPaise, locale)}
              </s>
            ) : null}
            <span className="block font-display text-3xl font-semibold leading-none tabular-nums text-fg">{ladder.payPaise === 0 ? labels.free : formatPaise(ladder.payPaise, locale)}</span>
            {count > 0 && ladder.payPaise > 0 ? (
              <span className="mt-1 block text-xs text-muted">{fillTemplate(labels.perSession, { amount: formatPaise(Math.round(ladder.payPaise / count / 100) * 100, locale) })}</span>
            ) : null}
          </p>
        </div>
        {ladder.savePaise > 0 ? (
          <p className="relative mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-emerald-600/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              {fillTemplate(offerLabels.youSave, { amount: formatPaise(ladder.savePaise, locale) })} · {fillTemplate(offerLabels.percentOff, { percent: ladder.savePercent })}
            </span>
            {offer ? <span className="inline-flex items-center rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent-ink">{offer.label}</span> : null}
          </p>
        ) : null}
        {description ? <p className="relative mt-3 text-pretty text-sm leading-relaxed text-muted">{description}</p> : null}
        <p className="relative mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-fg">
          <span className="inline-flex items-center gap-1.5">
            <Crown className="size-4 text-accent-ink" aria-hidden />
            {planCountText(count, labels)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="size-4 text-accent-ink" aria-hidden />
            {fillTemplate(labels.valid, { validity: planValidityText(validity, labels) })}
          </span>
        </p>
        <div className="relative mt-4 rounded-2xl bg-subtle/70 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{labels.includes}</p>
          <ul className="mt-2 space-y-1.5">
            {lines.map((line) => (
              <li key={line.id} className="flex gap-2 text-sm text-fg">
                <Check className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                <span className="min-w-0">{planLineText(line, names, labels)}</span>
              </li>
            ))}
          </ul>
        </div>
        {action ? <div className="relative mt-auto pt-5">{action}</div> : null}
      </article>
    </div>
  );
}
