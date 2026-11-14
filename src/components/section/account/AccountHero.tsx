"use client";

import { ArrowRight, Award, CalendarDays, CalendarPlus, Crown, LayoutDashboard, LogOut, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { NightBand } from "@/components/common/astro/NightBand";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { rashiSlugs } from "@/config/horoscope.config";
import type { AccountBookingsSummary } from "@/lib/account/account-data";
import { earnedBadges, nextBadge, type BadgeColor, type BadgeOverrides, type BadgeSetting } from "@/lib/clients/badges";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { creditsLeft, subscriptionState } from "@/lib/subscriptions/credits";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, AccountRole, ClientSubscription, Locale, PlanWords } from "@/types";
import { standingOf } from "./AccountJourney";

export type AccountTab = "overview" | "bookings" | "plans" | "kundlis" | "details";

const TILE_GRID_COLS: Record<number, string> = {
  1: "lg:grid-cols-1",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
};

const tileClass =
  "group flex min-w-0 items-center gap-2.5 rounded-2xl bg-brand-ivory/[0.07] p-3 text-left ring-1 ring-brand-ivory/15 transition-colors hover:bg-brand-ivory/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold sm:gap-3 sm:px-4";

type PulseItemBase = { key: string; icon: typeof Sparkles; rashi?: number; label: string; value: string; sub?: string };
type PulseItem = (PulseItemBase & { kind: "link"; href: string }) | (PulseItemBase & { kind: "tab"; tab: AccountTab });

/**
 * Cosmic header inside `NightBand`: avatar + optional Rashi crest, greeting,
 * quick "Book a session" + "Sign out" actions, compact 2-column Cosmic Pulse
 * tiles on mobile (expanding cleanly up to 4 columns on desktop), and the
 * team's dashboard bar.
 */
export function AccountHero({
  titleId,
  content,
  locale,
  firstName,
  email,
  role,
  moonSign,
  rashiNames,
  bookingsSummary,
  plans,
  badges,
  serviceNames,
  now,
  ready,
  signingOut,
  onSignOut,
  onSelectTab,
}: {
  titleId: string;
  content: AccountContent["account"];
  locale: Locale;
  firstName: string;
  email: string;
  role: AccountRole;
  moonSign: number | null;
  rashiNames: string[];
  bookingsSummary: AccountBookingsSummary | null;
  plans: ClientSubscription[] | null;
  badges: { settings: BadgeSetting[]; tags: { name: PlanWords; color: BadgeColor }[]; overrides?: BadgeOverrides } | null;
  serviceNames: Record<string, string>;
  now: number;
  ready: boolean;
  signingOut: boolean;
  onSignOut: () => void;
  onSelectTab: (tab: AccountTab) => void;
}) {
  const pulseItems: PulseItem[] = [];

  if (ready && bookingsSummary) {
    if (moonSign !== null) {
      pulseItems.push({
        kind: "link",
        key: "rashi",
        href: `/horoscope/today/${at(rashiSlugs, moonSign)}/`,
        icon: Sparkles,
        rashi: moonSign,
        label: content.forYou.rashi,
        value: at(rashiNames, moonSign),
      });
    } else {
      pulseItems.push({
        kind: "tab",
        key: "rashi-empty",
        tab: "details",
        icon: Sparkles,
        label: content.forYou.title,
        value: content.hero.addBirth,
      });
    }

    const upcoming = bookingsSummary.spotlight;
    if (upcoming) {
      pulseItems.push({
        kind: "tab",
        key: "next-session",
        tab: "bookings",
        icon: CalendarDays,
        label: content.hero.nextSession,
        value: serviceNames[upcoming.serviceSlug] ?? upcoming.serviceSlug,
        sub: formatDateTime(upcoming.startsAt, locale, "Asia/Kolkata"),
      });
    } else if (bookingsSummary.counts.all > 0) {
      pulseItems.push({
        kind: "tab",
        key: "bookings-link",
        tab: "bookings",
        icon: CalendarDays,
        label: content.bookings.title,
        value: `${bookingsSummary.counts.all} · ${content.hero.seeAll}`,
      });
    }

    if (plans && plans.length > 0) {
      const livePlans = plans.filter((plan) => {
        const state = subscriptionState(plan, now);
        return state === "active" || state === "ending" || state === "upcoming";
      });
      const left = livePlans.reduce((sum, plan) => sum + creditsLeft(plan.lines), 0);
      const label =
        livePlans.length === 0
          ? content.plans.renew
          : left === 1
            ? content.hero.creditLeft
            : fillTemplate(content.hero.creditsLeft, { count: left });
      pulseItems.push({
        kind: "tab",
        key: "plans",
        tab: "plans",
        icon: Crown,
        label: content.plans.title,
        value: label,
      });
    }

    if (plans && badges) {
      const standing = standingOf(bookingsSummary, plans, now);
      const earned = earnedBadges(badges.settings, standing, badges.tags, locale, badges.overrides);
      const next = nextBadge(badges.settings, standing, locale, badges.overrides);
      if (standing.sessions > 0 || plans.length > 0 || earned.length > 0) {
        const journeySummary =
          earned.length > 0
            ? earned.map((badge) => badge.name).join(" · ")
            : next
              ? `${next.have}/${next.need} · ${next.name}`
              : fillTemplate(content.journey.sessionsDone, { count: standing.sessions });
        pulseItems.push({
          kind: "tab",
          key: "journey",
          tab: "overview",
          icon: Award,
          label: content.journey.title,
          value: journeySummary,
        });
      }
    }
  }

  return (
    <NightBand className="py-6 sm:py-8 md:py-10">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <div className="relative shrink-0">
            <span
              aria-hidden
              className="grid size-12 place-items-center rounded-full bg-brand-gold font-display text-xl font-bold text-brand-indigo ring-4 ring-brand-ivory/10 sm:size-14 sm:text-2xl md:size-16"
            >
              {(Array.from(firstName || email)[0] ?? "").toUpperCase()}
            </span>
            {moonSign !== null ? (
              <span
                aria-hidden
                className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-brand-indigo text-brand-gold ring-2 ring-brand-gold/60 sm:size-7"
              >
                <RashiGlyph rashi={moonSign} className="size-3.5 sm:size-4" />
              </span>
            ) : null}
          </div>
          <div className="min-w-0">
            <h1 id={titleId} className="break-words font-display text-xl font-semibold leading-tight text-brand-ivory sm:text-2xl md:text-3xl">
              {firstName ? fillTemplate(content.greeting, { name: firstName }) : content.greetingNoName}
            </h1>
            <p className="mt-0.5 break-all text-xs text-brand-lavender sm:mt-1 sm:text-sm">{fillTemplate(content.signedInAs, { email })}</p>
            {role !== "client" ? (
              <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-gold/15 px-2.5 py-0.5 text-xs font-semibold text-brand-gold ring-1 ring-brand-gold/30">
                <ShieldCheck className="size-3.5" aria-hidden />
                {content.roles[role]}
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
          <LocalizedLink
            href="/services/"
            locale={locale}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-full bg-brand-gold px-4 text-sm font-semibold text-brand-indigo transition-colors hover:bg-brand-gold/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory sm:px-5"
          >
            <CalendarPlus className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{content.hero.bookNow}</span>
          </LocalizedLink>
          <button
            type="button"
            disabled={signingOut}
            onClick={onSignOut}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-full border border-brand-ivory/30 px-4 text-sm font-medium text-brand-ivory transition-colors hover:border-brand-ivory/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold disabled:opacity-60 sm:px-5"
          >
            <LogOut className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{content.signOut}</span>
          </button>
        </div>
      </div>

      {pulseItems.length > 0 ? (
        <div
          className={cn(
            "mt-5 grid grid-cols-2 gap-2.5 border-t border-brand-ivory/10 pt-4 sm:mt-6 sm:gap-3 sm:pt-5",
            TILE_GRID_COLS[pulseItems.length] ?? "lg:grid-cols-4",
          )}
        >
          {pulseItems.map((item, index) => {
            const Icon = item.icon;
            const spanOdd = pulseItems.length % 2 === 1 && index === pulseItems.length - 1;
            const inner = (
              <>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-gold/15 text-brand-gold sm:size-10 sm:rounded-xl">
                  {item.rashi !== undefined ? (
                    <RashiGlyph rashi={item.rashi} className="size-5 sm:size-6" />
                  ) : (
                    <Icon className="size-4 sm:size-5" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] text-brand-lavender sm:text-xs">{item.label}</span>
                  <span className="block truncate font-display text-xs font-semibold text-brand-ivory sm:text-sm">{item.value}</span>
                  {item.sub ? <span className="block truncate text-[11px] text-brand-gold sm:text-xs">{item.sub}</span> : null}
                </span>
                <ArrowRight className="hidden size-4 shrink-0 text-brand-lavender transition-transform group-hover:translate-x-0.5 sm:block" aria-hidden />
              </>
            );
            const cls = cn(tileClass, spanOdd && "col-span-2 lg:col-span-1");
            return item.kind === "link" ? (
              <LocalizedLink key={item.key} href={item.href} locale={locale} className={cls}>
                {inner}
              </LocalizedLink>
            ) : (
              <button key={item.key} type="button" onClick={() => onSelectTab(item.tab)} className={cls}>
                {inner}
              </button>
            );
          })}
        </div>
      ) : null}

      {role !== "client" ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-brand-ivory/[0.06] px-4 py-3 ring-1 ring-brand-ivory/10 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-brand-lavender">{content.adminNote}</p>
          <Link
            href="/dashboard/"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-brand-gold px-5 text-sm font-semibold text-brand-indigo transition-colors hover:bg-brand-gold/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory"
          >
            <LayoutDashboard className="size-4" aria-hidden />
            {content.openDashboard}
          </Link>
        </div>
      ) : null}
    </NightBand>
  );
}
