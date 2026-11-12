"use client";

import { Award, Sparkles, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { loadMyBadges, loadMySubscriptions, type AccountBookingsSummary } from "@/lib/account/account-data";
import { BADGE_CLASS, earnedBadges, nextBadge, standingFromPlans, type BadgeColor, type BadgeOverrides, type BadgeSetting, type ClientStanding, type EarnedBadge } from "@/lib/clients/badges";
import { sessionHeld } from "@/lib/clients/loyalty";
import { fillTemplate, formatMonthYearOf } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountBooking, AccountContent, ClientSubscription, Locale, PlanWords } from "@/types";

type Labels = AccountContent["account"]["journey"];

export type AccountJourneyData = {
  settings: BadgeSetting[];
  tags: { name: PlanWords; color: BadgeColor }[];
  overrides?: BadgeOverrides;
  plans: ClientSubscription[];
};

/** A client's standing from precomputed server summary or an array of bookings. */
export const standingOf = (
  bookingsOrSummary: readonly AccountBooking[] | Pick<AccountBookingsSummary, "heldSessions" | "firstHeldAt">,
  plans: readonly ClientSubscription[],
  now: number,
): ClientStanding => {
  const heldCount =
    "heldSessions" in bookingsOrSummary
      ? bookingsOrSummary.heldSessions
      : bookingsOrSummary.filter((booking) => sessionHeld(booking, now)).length;
  return standingFromPlans(heldCount, plans, now);
};

/** Whether the journey card has anything to celebrate yet (sessions, plans, or an assigned badge). */
export const hasJourneyStanding = (
  bookingsOrSummary: readonly AccountBooking[] | Pick<AccountBookingsSummary, "heldSessions" | "firstHeldAt">,
  plans: readonly ClientSubscription[],
  now: number,
  badgesData?: Pick<AccountJourneyData, "settings" | "tags" | "overrides"> | null,
  locale = "en",
): boolean => {
  const standing = standingOf(bookingsOrSummary, plans, now);
  if (standing.sessions > 0 || plans.length > 0) return true;
  if (!badgesData) return false;
  return earnedBadges(badgesData.settings, standing, badgesData.tags, locale, badgesData.overrides).length > 0;
};

/**
 * "Your journey": the loyalty badges a client has earned (or been assigned), a
 * progress ring to the next session badge, and milestones (a year with
 * Siddhesh, their Nth session). Nothing until they've had a session, plan, or badge.
 */
export function AccountJourney({
  bookings = [],
  summary,
  content,
  locale,
  preloaded,
  className,
}: {
  bookings?: AccountBooking[];
  summary?: Pick<AccountBookingsSummary, "heldSessions" | "firstHeldAt">;
  content: Labels;
  locale: Locale;
  /** Preloaded badges and plans from `AccountHome`, avoiding a second fetch. */
  preloaded?: AccountJourneyData | null;
  className?: string;
}) {
  const [fetched, setFetched] = useState<AccountJourneyData | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (preloaded !== undefined) return;
    let active = true;
    Promise.all([loadMyBadges(), loadMySubscriptions()]).then(
      ([badges, plans]) => active && setFetched({ ...badges, plans }),
      () => active && setFetched({ settings: [], tags: [], overrides: {}, plans: [] }),
    );
    return () => {
      active = false;
    };
  }, [preloaded]);

  const state = preloaded !== undefined ? preloaded : fetched;
  const standingSource = summary ?? bookings;
  const standing = state ? standingOf(standingSource, state.plans, now) : null;
  const badges: EarnedBadge[] = state && standing ? earnedBadges(state.settings, standing, state.tags, locale, state.overrides) : [];
  const next = state && standing ? nextBadge(state.settings, standing, locale, state.overrides) : null;

  // Hidden until they have a session, a plan, or a badge assigned by an owner.
  if (!state || !standing || (standing.sessions === 0 && state.plans.length === 0 && badges.length === 0)) return null;

  const held = [...bookings].filter((booking) => sessionHeld(booking, now)).sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
  const firstHeldAt = summary?.firstHeldAt ?? held[0]?.endsAt ?? null;
  const years = firstHeldAt ? Math.floor((now - Date.parse(firstHeldAt)) / (365 * 86_400_000)) : 0;
  const milestones: { icon: typeof Star; label: string }[] = [];
  if (years >= 1) milestones.push({ icon: Sparkles, label: years === 1 ? content.year : fillTemplate(content.years, { count: years }) });
  if (standing.sessions >= 5) milestones.push({ icon: Star, label: fillTemplate(content.nthSession, { count: standing.sessions }) });
  else if (firstHeldAt) milestones.push({ icon: Star, label: `${content.firstSession} · ${formatMonthYearOf(firstHeldAt, locale)}` });
  if (state.plans.length > 0) milestones.push({ icon: Award, label: content.firstPlan });

  const pct = next ? Math.min(100, Math.round((next.have / next.need) * 100)) : 100;

  return (
    <section className={cn("flex h-full flex-col overflow-hidden rounded-[2rem] border border-accent-ink/30 bg-surface", className)}>
      <header className="flex items-center gap-2 border-b border-border bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.12),transparent_60%)] px-5 py-4">
        <Award className="size-5 text-accent-ink" aria-hidden />
        <h2 className="font-display text-lg font-semibold text-fg">{content.title}</h2>
      </header>
      <div className="flex flex-1 flex-col justify-between gap-5 p-5">
        <div className="flex flex-wrap items-center gap-4">
          {next ? (
            <div
              className="relative grid size-20 shrink-0 place-items-center"
              role="img"
              aria-label={fillTemplate(next.have + 1 >= next.need ? content.nextOne : content.next, {
                count: next.need - next.have,
                s: next.need - next.have === 1 ? "" : "s",
                badge: next.name,
              })}
            >
              <svg viewBox="0 0 36 36" className="size-20 -rotate-90" aria-hidden>
                <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-subtle" strokeWidth="3" />
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="none"
                  className="stroke-accent-ink motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={97.4}
                  strokeDashoffset={97.4 * (1 - pct / 100)}
                />
              </svg>
              <span className="absolute font-display text-lg font-semibold tabular-nums text-fg">
                {next.have}
                <span className="text-muted">/{next.need}</span>
              </span>
            </div>
          ) : (
            <span className="grid size-20 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-ink">
              <Star className="size-8" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            {badges.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {badges.map((badge, index) => (
                  <li key={`${badge.kind}-${index}`} className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold", BADGE_CLASS[badge.color])}>
                    <Star className="size-3.5" aria-hidden />
                    {badge.name}
                  </li>
                ))}
              </ul>
            ) : null}
            {next ? (
              <p className="mt-2 text-sm text-muted">
                {fillTemplate(next.need - next.have === 1 ? content.nextOne : content.next, {
                  count: next.need - next.have,
                  s: next.need - next.have === 1 ? "" : "s",
                  badge: next.name,
                })}
              </p>
            ) : badges.length === 0 ? (
              <p className="text-sm text-muted">{fillTemplate(content.sessionsDone, { count: standing.sessions })}</p>
            ) : null}
          </div>
        </div>

        {milestones.length > 0 ? (
          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{content.milestones}</p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
              {milestones.map((milestone, index) => {
                const Icon = milestone.icon;
                return (
                  <li key={index} className="flex items-center gap-2 text-sm text-fg">
                    <Icon className="size-4 shrink-0 text-accent-ink" aria-hidden />
                    {milestone.label}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
