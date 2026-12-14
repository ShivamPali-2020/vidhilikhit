"use client";

import { ArrowRight, CalendarClock, Check, ChevronDown, Crown, Loader2, Sparkles, Ticket } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { buttonClasses } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { loadMySubscriptions } from "@/lib/account/account-data";
import { creditsLeft, daysLeft, subscriptionState } from "@/lib/subscriptions/credits";
import { lastDayOf } from "@/lib/subscriptions/plans";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, BirthDetails, ClientSubscription, LineBalance, Locale, PlanBookableService, SubscriptionState, UiDictionary } from "@/types";
import type { BookingLabels } from "./AccountView";

const PlanBookingFlow = lazy(() => import("./PlanBookingFlow").then((module) => ({ default: module.PlanBookingFlow })));

type Labels = AccountContent["account"]["plans"];

/** Whether a subscription is currently running or scheduled to start. */
const isLivePlan = (state: SubscriptionState) => state === "active" || state === "ending" || state === "upcoming";

/**
 * The signed-in client's plans ("Your plans"): active plans side-by-side with
 * visual credit meters and a **Book** button, plus ended and cancelled plans
 * tucked neatly in a collapsible drawer. Nothing when they have no plans.
 */
export function AccountPlans({
  content,
  services,
  serviceNames,
  bookingLabels,
  contact,
  savedBirth,
  locale,
  token,
  formLabels,
  phoneLabels,
  plans: controlledPlans,
  onReload,
  variant = "full",
  onViewAll,
  seeAllLabel,
  className,
}: {
  content: Labels;
  services: PlanBookableService[];
  serviceNames: Record<string, string>;
  bookingLabels: BookingLabels;
  contact: { name: string; phone: string };
  savedBirth?: BirthDetails | null;
  locale: Locale;
  token: string;
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  /** Preloaded plans from `AccountHome` (omitted when used standalone). */
  plans?: ClientSubscription[] | null;
  /** Called after booking a session with a credit so plans & bookings refresh together. */
  onReload?: () => void;
  variant?: "full" | "summary";
  onViewAll?: () => void;
  seeAllLabel?: string;
  className?: string;
}) {
  const [fetchedPlans, setFetchedPlans] = useState<ClientSubscription[] | null>(null);
  const [now] = useState(() => Date.now());
  const [booking, setBooking] = useState<{ plan: ClientSubscription; service: PlanBookableService } | null>(null);
  const [showPast, setShowPast] = useState(false);

  const load = () =>
    loadMySubscriptions().then(
      (rows) => setFetchedPlans(rows),
      () => setFetchedPlans([]),
    );

  useEffect(() => {
    if (controlledPlans !== undefined) return;
    let active = true;
    loadMySubscriptions().then(
      (rows) => active && setFetchedPlans(rows),
      () => active && setFetchedPlans([]),
    );
    return () => {
      active = false;
    };
  }, [controlledPlans]);

  const plans = controlledPlans !== undefined ? controlledPlans : fetchedPlans;

  // Nothing while loading-empty, and nothing at all when they have no plans (the section stays out of the way).
  if (plans === null) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-3xl border border-border bg-surface p-5 text-sm text-muted">
        <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
        {content.loading}
      </p>
    );
  }
  if (plans.length === 0) return null;

  const sorted = [...plans].sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt));
  const activePlans = sorted.filter((plan) => isLivePlan(subscriptionState(plan, now)));
  const pastPlans = sorted.filter((plan) => !isLivePlan(subscriptionState(plan, now)));
  const serviceOf = (slug: string) => services.find((item) => item.slug === slug) ?? null;
  const openBooking = (plan: ClientSubscription, slug: string) => {
    const service = serviceOf(slug);
    if (service) setBooking({ plan, service });
  };

  const summary = variant === "summary";
  const summaryPlans = activePlans.length > 0 ? activePlans.slice(0, 2) : pastPlans.slice(0, 1);

  return (
    <section
      aria-labelledby={summary ? "account-plans-summary" : "account-plans"}
      className={cn(
        summary
          ? "flex h-full flex-col justify-between overflow-hidden rounded-[2rem] border border-accent-ink/35 bg-surface"
          : "space-y-6",
        className,
      )}
    >
      {summary ? (
        <>
          <div>
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.12),transparent_60%)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Crown className="size-5 text-accent-ink" aria-hidden />
                <h2 id="account-plans-summary" className="font-display text-lg font-semibold text-fg">
                  {content.title}
                </h2>
              </div>
              {onViewAll && seeAllLabel ? (
                <button
                  type="button"
                  onClick={onViewAll}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {seeAllLabel}
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : null}
            </header>
            <ul className="divide-y divide-border">
              {summaryPlans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  now={now}
                  locale={locale}
                  content={content}
                  serviceNames={serviceNames}
                  onPick={(slug) => openBooking(plan, slug)}
                  embedded
                />
              ))}
            </ul>
          </div>
          {activePlans.length > 0 ? (
            <p className="border-t border-border/60 bg-subtle/40 px-5 py-3 text-xs leading-relaxed text-muted">{content.how}</p>
          ) : null}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-[2rem] border border-accent-ink/30 bg-surface p-5 md:flex-row md:items-center md:justify-between md:p-6">
            <div className="min-w-0">
              <h2 id="account-plans" className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
                <Crown className="size-5 text-accent-ink" aria-hidden />
                {content.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{content.how}</p>
            </div>
            <LocalizedLink
              href="/services/#plans"
              locale={locale}
              className={cn(buttonClasses({ variant: "secondary" }), "h-10 shrink-0 self-start px-4 text-sm md:self-auto")}
            >
              <Sparkles className="size-4" aria-hidden />
              {content.explore}
            </LocalizedLink>
          </div>

          {activePlans.length > 0 ? (
            <div className="space-y-4">
              {pastPlans.length > 0 ? (
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{content.activeSection}</h3>
              ) : null}
              <ul className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                {activePlans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    now={now}
                    locale={locale}
                    content={content}
                    serviceNames={serviceNames}
                    onPick={(slug) => openBooking(plan, slug)}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          {pastPlans.length > 0 ? (
            <div className="space-y-4">
              {activePlans.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowPast((open) => !open)}
                  aria-expanded={showPast}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-muted transition-colors hover:border-accent-ink/40 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span>{fillTemplate(content.pastToggle, { count: pastPlans.length })}</span>
                  <ChevronDown className={cn("size-4 transition-transform", showPast && "rotate-180")} aria-hidden />
                </button>
              ) : null}
              {showPast || activePlans.length === 0 ? (
                <ul className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                  {pastPlans.map((plan) => (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      now={now}
                      locale={locale}
                      content={content}
                      serviceNames={serviceNames}
                      onPick={(slug) => openBooking(plan, slug)}
                    />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {booking ? (
        <Suspense fallback={null}>
          <PlanBookingFlow
            plan={booking.plan}
            service={booking.service}
            content={content}
            bookingLabels={bookingLabels}
            contact={contact}
            savedBirth={savedBirth}
            formLabels={formLabels}
            phoneLabels={phoneLabels}
            locale={locale}
            token={token}
            onClose={() => setBooking(null)}
            onBooked={() => {
              setBooking(null);
              if (onReload) {
                onReload();
              } else {
                setFetchedPlans(null);
                void load();
              }
            }}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

/** One subscription card with its validity badge, credit lines, and renewal nudge. */
function PlanCard({
  plan,
  now,
  locale,
  content,
  serviceNames,
  onPick,
  embedded = false,
}: {
  plan: ClientSubscription;
  now: number;
  locale: Locale;
  content: Labels;
  serviceNames: Record<string, string>;
  onPick: (slug: string) => void;
  embedded?: boolean;
}) {
  const state = subscriptionState(plan, now);
  const active = state === "active" || state === "ending";
  const remaining = creditsLeft(plan.lines);
  const statusText =
    state === "cancelled"
      ? content.cancelled
      : state === "ended"
        ? fillTemplate(content.endedOn, { date: formatLongDate(lastDayOf(plan.endsAt), locale) })
        : active && daysLeft(plan.endsAt, now) <= 30
          ? daysLeft(plan.endsAt, now) === 1
            ? content.dayLeft
            : fillTemplate(content.daysLeft, { count: daysLeft(plan.endsAt, now) })
          : fillTemplate(content.endsOn, { date: formatLongDate(lastDayOf(plan.endsAt), locale) });

  return (
    <li
      className={cn(
        embedded ? "p-5" : "relative overflow-hidden rounded-[2rem] border bg-surface p-5 md:p-6",
        !embedded && (active ? "border-accent-ink/40" : "border-border opacity-75"),
        embedded && !active && "opacity-75",
      )}
    >
      {!embedded && active ? (
        <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-gold via-accent to-brand-indigo" />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand-gold to-accent px-3 py-1 text-sm font-semibold text-brand-indigo">
            {plan.kind === "credits" ? <Ticket className="size-4" aria-hidden /> : <Crown className="size-4" aria-hidden />}
            {plan.plan.name[locale] ?? plan.plan.name.en}
          </span>
          {plan.kind === "credits" ? <span className="rounded-full bg-brand-indigo px-2.5 py-0.5 text-xs font-semibold text-brand-gold">{content.creditsMark}</span> : null}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {active && remaining > 0 ? (
            <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-accent-ink">
              {fillTemplate(content.left, {
                left: remaining,
                total: plan.lines.reduce((sum, line) => sum + line.total, 0),
              })}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 text-xs text-muted sm:text-sm">
            <CalendarClock className="size-4 shrink-0" aria-hidden />
            {statusText}
          </span>
        </div>
      </div>

      <ul className="mt-4 space-y-2.5">
        {plan.lines.map((line) => (
          <PlanLine
            key={line.id}
            line={line}
            names={serviceNames}
            content={content}
            canBook={active && line.left > 0}
            onBook={() => {
              const slug = line.services[0];
              if (slug) onPick(slug);
            }}
            many={line.services.length > 1}
            onPick={onPick}
          />
        ))}
      </ul>

      {plan.kind === "credits" ? (
        state === "ending" && remaining > 0 ? <p className="mt-4 rounded-2xl border border-accent-ink/25 bg-accent/5 p-3.5 text-xs text-muted">{content.creditsEnding}</p> : null
      ) : state === "ending" || state === "ended" || state === "cancelled" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-ink/25 bg-accent/5 p-3.5">
          <p className="min-w-0 flex-1 text-xs text-muted">{content.renewHint}</p>
          <LocalizedLink href="/services/#plans" locale={locale} className={cn(buttonClasses({ variant: "secondary" }), "h-9 shrink-0 px-4 text-sm")}>
            <Sparkles className="size-3.5" aria-hidden />
            {content.renew}
          </LocalizedLink>
        </div>
      ) : null}
    </li>
  );
}

/** Visual credit meter: glowing pips for up to 8 credits, proportional bar beyond. */
function CreditMeter({ line }: { line: LineBalance }) {
  if (line.total <= 0) return null;
  if (line.total <= 8) {
    const usedCount = Math.min(line.total, line.used);
    const waitingCount = Math.min(line.total - usedCount, line.waiting);
    return (
      <div className="mt-2.5 flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: line.total }).map((_, index) => {
          const isUsed = index < usedCount;
          const isWaiting = !isUsed && index < usedCount + waitingCount;
          return (
            <span
              key={index}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                isUsed ? "bg-border" : isWaiting ? "bg-accent/55" : "bg-gradient-to-r from-brand-gold to-accent-ink",
              )}
            />
          );
        })}
      </div>
    );
  }
  const usedPct = Math.round((line.used / line.total) * 100);
  const waitingPct = Math.round((line.waiting / line.total) * 100);
  const leftPct = Math.max(0, 100 - usedPct - waitingPct);
  return (
    <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-border/60" aria-hidden>
      {usedPct > 0 ? <span className="bg-border" style={{ width: `${usedPct}%` }} /> : null}
      {waitingPct > 0 ? <span className="bg-accent/55" style={{ width: `${waitingPct}%` }} /> : null}
      {leftPct > 0 ? <span className="bg-gradient-to-r from-brand-gold to-accent-ink" style={{ width: `${leftPct}%` }} /> : null}
    </div>
  );
}

/** One line of a plan: its consultations, visual credits left, and a Book button (or a chooser for a pool). */
function PlanLine({
  line,
  names,
  content,
  canBook,
  onBook,
  many,
  onPick,
}: {
  line: LineBalance;
  names: Record<string, string>;
  content: Labels;
  canBook: boolean;
  onBook: () => void;
  many: boolean;
  onPick: (slug: string) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const label = line.services.map((slug) => names[slug] ?? slug).join(" · ");
  return (
    <li className="rounded-2xl bg-subtle/60 p-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-fg">{label}</p>
          <p className="mt-0.5 text-xs text-muted">
            {line.left > 0 ? fillTemplate(content.left, { left: line.left, total: line.total }) : content.usedUp}
            {line.waiting > 0 ? ` · ${fillTemplate(content.waiting, { count: line.waiting })}` : ""}
          </p>
          <CreditMeter line={line} />
        </div>
        {canBook ? (
          <button
            type="button"
            onClick={() => (many ? setChoosing((value) => !value) : onBook())}
            className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-9 sm:w-auto"
          >
            <Crown className="size-3.5" aria-hidden />
            {content.book1}
          </button>
        ) : null}
      </div>
      {choosing && many ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs font-semibold text-muted">{content.choose}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {line.services.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => {
                  setChoosing(false);
                  onPick(slug);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Check className="size-3.5 text-accent-ink" aria-hidden />
                {names[slug] ?? slug}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </li>
  );
}
