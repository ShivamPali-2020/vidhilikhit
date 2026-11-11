"use client";

import { CalendarClock, Check, Crown, Loader2, Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { buttonClasses } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { loadMySubscriptions } from "@/lib/account/account-data";
import { daysLeft, subscriptionState } from "@/lib/subscriptions/credits";
import { lastDayOf } from "@/lib/subscriptions/plans";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, BirthDetails, ClientSubscription, LineBalance, Locale, PlanBookableService, UiDictionary } from "@/types";
import type { BookingLabels } from "./AccountView";

const PlanBookingFlow = lazy(() => import("./PlanBookingFlow").then((module) => ({ default: module.PlanBookingFlow })));

type Labels = AccountContent["account"]["plans"];

/**
 * The signed-in client's plans ("Your plans"): each running plan with its
 * credits per consultation and a **Book** button that opens a short flow to
 * pick a time and send a request (one credit, no payment). Ended and
 * cancelled plans show faded. Nothing when they have no plans.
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
}) {
  const [plans, setPlans] = useState<ClientSubscription[] | null>(null);
  const [now] = useState(() => Date.now());
  const [booking, setBooking] = useState<{ plan: ClientSubscription; service: PlanBookableService } | null>(null);

  const load = () =>
    loadMySubscriptions().then(
      (rows) => setPlans(rows),
      () => setPlans([]),
    );
  useEffect(() => {
    let active = true;
    loadMySubscriptions().then(
      (rows) => active && setPlans(rows),
      () => active && setPlans([]),
    );
    return () => {
      active = false;
    };
  }, []);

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
  const serviceOf = (slug: string) => services.find((item) => item.slug === slug) ?? null;

  return (
    <section className="overflow-hidden rounded-3xl border border-accent-ink/40 bg-surface">
      <header className="flex items-center gap-2 border-b border-border bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.12),transparent_60%)] px-5 py-4">
        <Crown className="size-5 text-accent-ink" aria-hidden />
        <h2 className="font-display text-lg font-semibold text-fg">{content.title}</h2>
      </header>
      <ul className="divide-y divide-border">
        {sorted.map((plan) => {
          const state = subscriptionState(plan, now);
          const active = state === "active" || state === "ending";
          return (
            <li key={plan.id} className={cn("p-5", !active && "opacity-70")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand-gold to-accent px-3 py-1 text-sm font-semibold text-brand-indigo">
                  <Crown className="size-4" aria-hidden />
                  {plan.plan.name[locale] ?? plan.plan.name.en}
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                  <CalendarClock className="size-4" aria-hidden />
                  {state === "cancelled"
                    ? content.cancelled
                    : state === "ended"
                      ? fillTemplate(content.endedOn, { date: formatLongDate(lastDayOf(plan.endsAt), locale) })
                      : active && daysLeft(plan.endsAt, now) <= 30
                        ? daysLeft(plan.endsAt, now) === 1
                          ? content.dayLeft
                          : fillTemplate(content.daysLeft, { count: daysLeft(plan.endsAt, now) })
                        : fillTemplate(content.endsOn, { date: formatLongDate(lastDayOf(plan.endsAt), locale) })}
                </span>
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
                      const slug = line.services[0] ?? "";
                      const service = serviceOf(slug);
                      if (service) setBooking({ plan, service });
                    }}
                    many={line.services.length > 1}
                    onPick={(slug) => {
                      const service = serviceOf(slug);
                      if (service) setBooking({ plan, service });
                    }}
                  />
                ))}
              </ul>
              {active ? <p className="mt-3 text-xs text-muted">{content.how}</p> : null}
              {/* Ending soon or over: nudge them to the public plans screen to pick a new plan (no resurrecting a deleted one). */}
              {state === "ending" || state === "ended" || state === "cancelled" ? (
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
        })}
      </ul>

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
              setPlans(null);
              void load();
            }}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

/** One line of a plan: its consultations, credits left, and a Book button (or a chooser for a pool). */
function PlanLine({ line, names, content, canBook, onBook, many, onPick }: { line: LineBalance; names: Record<string, string>; content: Labels; canBook: boolean; onBook: () => void; many: boolean; onPick: (slug: string) => void }) {
  const [choosing, setChoosing] = useState(false);
  const label = line.services.map((slug) => names[slug] ?? slug).join(" · ");
  return (
    <li className="rounded-2xl bg-subtle/60 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg">{label}</p>
          <p className="mt-0.5 text-xs text-muted">{line.left > 0 ? fillTemplate(content.left, { left: line.left, total: line.total }) : content.usedUp}</p>
        </div>
        {canBook ? (
          <button
            type="button"
            onClick={() => (many ? setChoosing((value) => !value) : onBook())}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
