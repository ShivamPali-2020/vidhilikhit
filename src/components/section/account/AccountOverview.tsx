"use client";

import { ArrowRight, CalendarDays, CalendarPlus, ChevronRight, Crown, Layers, Sparkles, Video } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import type { AccountBookingsSummary } from "@/lib/account/account-data";
import { joinWords } from "@/lib/booking-rules/meet";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type {
  AccountContent,
  AccountProfile,
  ClientSubscription,
  Locale,
  PlanBookableService,
  SavedKundli,
  UiDictionary,
} from "@/types";
import { SharedNotes, STATUS_TONES } from "./AccountBookings";
import { bookingChargeText } from "./bookings-view";
import { AccountForYou } from "./AccountForYou";
import type { AccountTab } from "./AccountHero";
import { AccountJourney, hasJourneyStanding, type AccountJourneyData } from "./AccountJourney";
import { AccountPlans } from "./AccountPlans";
import type { BookingLabels } from "./AccountView";
import { SavedKundlis } from "./SavedKundlis";

const IST = "Asia/Kolkata";

/**
 * The Overview tab: a Next-session (or Latest-notes) spotlight on top when
 * relevant, followed by a balanced 2-column Bento grid whose final odd card
 * spans full width so there is never an empty half-column on laptop.
 */
export function AccountOverview({
  content,
  profile,
  bookingsSummary,
  kundlis,
  plans,
  journeyData,
  serviceNames,
  bookableServices,
  bookingLabels,
  rashiNames,
  formLabels,
  phoneLabels,
  locale,
  token,
  now,
  onKundlisChange,
  onPlansReload,
  onSelectTab,
}: {
  content: AccountContent["account"];
  profile: AccountProfile;
  bookingsSummary: AccountBookingsSummary;
  kundlis: SavedKundli[];
  plans: ClientSubscription[] | null;
  journeyData: AccountJourneyData | null;
  serviceNames: Record<string, string>;
  bookableServices: PlanBookableService[];
  bookingLabels: BookingLabels;
  rashiNames: string[];
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  token: string;
  now: number;
  onKundlisChange: (update: (kundlis: SavedKundli[]) => SavedKundli[]) => void;
  onPlansReload: () => void;
  onSelectTab: (tab: AccountTab) => void;
}) {
  const upcoming = bookingsSummary.spotlight;
  const latestWithNotes = upcoming ? null : bookingsSummary.latestWithNotes;
  const showJourney = Boolean(journeyData && hasJourneyStanding(bookingsSummary, journeyData.plans, now, journeyData, locale));

  const bentoCards: { key: string; node: ReactNode }[] = [
    {
      key: "for-you",
      node: (
        <AccountForYou
          birth={profile.birthDetails}
          content={content.forYou}
          rashiNames={rashiNames}
          locale={locale}
          onAddBirth={() => onSelectTab("details")}
        />
      ),
    },
  ];

  if (showJourney && journeyData) {
    bentoCards.push({
      key: "journey",
      node: <AccountJourney summary={bookingsSummary} content={content.journey} locale={locale} preloaded={journeyData} />,
    });
  }

  if (plans && plans.length > 0) {
    bentoCards.push({
      key: "plans",
      node: (
        <AccountPlans
          content={content.plans}
          services={bookableServices}
          serviceNames={serviceNames}
          bookingLabels={bookingLabels}
          contact={{ name: profile.fullName, phone: profile.phone }}
          savedBirth={profile.birthDetails}
          locale={locale}
          token={token}
          formLabels={formLabels}
          phoneLabels={phoneLabels}
          plans={plans}
          onReload={onPlansReload}
          variant="summary"
          onViewAll={() => onSelectTab("plans")}
          seeAllLabel={content.hero.seeAll}
        />
      ),
    });
  }

  bentoCards.push({
    key: "kundlis",
    node: (
      <SavedKundlis
        kundlis={kundlis}
        onChange={onKundlisChange}
        content={content.kundlis}
        formLabels={formLabels}
        locale={locale}
        variant="summary"
        onViewAll={() => onSelectTab("kundlis")}
        seeAllLabel={content.hero.seeAll}
      />
    ),
  });

  if (!upcoming && !latestWithNotes) {
    const latestBooking = bookingsSummary.latest;
    bentoCards.push({
      key: "bookings-summary",
      node: (
        <section
          aria-labelledby="overview-bookings"
          className="flex h-full flex-col justify-between rounded-[2rem] border border-border bg-surface p-5 md:p-6"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="overview-bookings" className="flex items-center gap-2 font-display text-xl font-semibold text-fg md:text-2xl">
                <CalendarDays className="size-5 text-accent-ink" aria-hidden />
                {content.bookings.title}
              </h2>
              {bookingsSummary.counts.all > 0 ? (
                <button
                  type="button"
                  onClick={() => onSelectTab("bookings")}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {content.hero.seeAll}
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : null}
            </div>
            {latestBooking ? (
              <div className="mt-4 rounded-2xl border border-border bg-bg p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-fg">{serviceNames[latestBooking.serviceSlug] ?? latestBooking.serviceSlug}</p>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_TONES[latestBooking.status])}>
                    {content.bookings.statuses[latestBooking.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{formatDateTime(latestBooking.startsAt, locale, IST)}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <LocalizedLink
                    href={`/book/status/?id=${latestBooking.id}`}
                    locale={locale}
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50"
                  >
                    {content.bookings.open}
                    <ChevronRight className="size-4" aria-hidden />
                  </LocalizedLink>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl bg-subtle px-5 py-8 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
                  <CalendarPlus className="size-6" aria-hidden />
                </span>
                <p className="mt-3 text-fg">{content.bookings.empty}</p>
                <ButtonLink href={content.bookings.emptyCta.href} locale={locale} className="mt-4">
                  {content.bookings.emptyCta.label}
                </ButtonLink>
              </div>
            )}
          </div>
        </section>
      ),
    });
  }

  return (
    <div className="space-y-6">
      {upcoming ? (
        <section
          aria-labelledby="overview-next-session"
          className="relative overflow-hidden rounded-[2rem] border border-accent-ink/40 bg-surface bg-[radial-gradient(75%_110%_at_100%_0%,rgb(var(--c-accent)/0.14),transparent_60%)] p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-ink">
              <Sparkles className="size-3.5" aria-hidden />
              {content.bookings.spotlight}
            </p>
            <button
              type="button"
              onClick={() => onSelectTab("bookings")}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {content.hero.seeAll}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {upcoming.consultations ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-indigo px-2 py-0.5 text-[11px] font-semibold text-brand-gold ring-1 ring-brand-gold/40">
                    <Layers className="size-3" aria-hidden />
                    {fillTemplate(content.bookings.combo, { count: upcoming.consultations })}
                  </span>
                ) : null}
                <h2 id="overview-next-session" className="font-display text-xl font-semibold text-fg md:text-2xl">
                  {serviceNames[upcoming.serviceSlug] ?? upcoming.serviceSlug}
                </h2>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_TONES[upcoming.status])}>
                  {content.bookings.statuses[upcoming.status]}
                </span>
              </div>
              <p className="text-sm font-medium text-fg">{formatDateTime(upcoming.startsAt, locale, IST)}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <span>{fillTemplate(content.bookings.reference, { reference: upcoming.reference })}</span>
                <span aria-hidden>·</span>
                {upcoming.paidBy === "subscription" ? (
                  <span className="inline-flex items-center gap-1 font-medium text-accent-ink">
                    <Crown className="size-3" aria-hidden />
                    {bookingChargeText(upcoming, content.bookings, locale)}
                  </span>
                ) : (
                  <span>{bookingChargeText(upcoming, content.bookings, locale)}</span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {upcoming.status === "confirmed" && upcoming.meetUrl ? (
                <a
                  href={upcoming.meetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-auto"
                >
                  <Video className="size-4" aria-hidden />
                  {joinWords(upcoming.meetUrl, { meet: content.bookings.join, on: content.bookings.joinOn, link: content.bookings.joinLink })}
                </a>
              ) : null}
              {upcoming.payBy && Date.parse(upcoming.payBy) > now ? (
                <LocalizedLink
                  href={`/book/status/?id=${upcoming.id}`}
                  locale={locale}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-auto"
                >
                  {content.bookings.pay}
                  <ChevronRight className="size-4" aria-hidden />
                </LocalizedLink>
              ) : null}
              <LocalizedLink
                href={`/book/status/?id=${upcoming.id}`}
                locale={locale}
                className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-bg px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {content.bookings.open}
                <ChevronRight className="size-4" aria-hidden />
              </LocalizedLink>
            </div>
          </div>
        </section>
      ) : latestWithNotes && latestWithNotes.notes ? (
        <section
          aria-labelledby="overview-latest-notes"
          className="rounded-[2rem] border border-accent-ink/30 bg-surface p-5 md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="overview-latest-notes" className="font-display text-lg font-semibold text-fg">
                {serviceNames[latestWithNotes.serviceSlug] ?? latestWithNotes.serviceSlug}
              </h2>
              <p className="text-xs text-muted">
                {formatDateTime(latestWithNotes.startsAt, locale, IST)} · {fillTemplate(content.bookings.reference, { reference: latestWithNotes.reference })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab("bookings")}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {content.hero.seeAll}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
          <SharedNotes notes={latestWithNotes.notes} content={content.bookings} locale={locale} />
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {bentoCards.map(({ key, node }, index) => {
          const spanLast = bentoCards.length % 2 === 1 && index === bentoCards.length - 1;
          return (
            <div key={key} className={cn("min-w-0", spanLast && "lg:col-span-2")}>
              {node}
            </div>
          );
        })}
      </div>
    </div>
  );
}
