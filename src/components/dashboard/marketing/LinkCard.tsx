"use client";

import { ExternalLink, Lightbulb, Sparkles } from "lucide-react";
import { m } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { MARKETING_RULES } from "@/config/marketing.config";
import { badgesOf, placeOf, tipOf, type LinkBadge } from "@/lib/marketing/cards";
import { fillTemplate, formatDayMonth, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { EmailLinkCard, LinkNumbers, LinkPlatform, MarketingLinkCard } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { LinkActions, MiniFunnel, Sparkline } from "./parts";
import { PLATFORM_STYLE, PlatformMark } from "./platforms";

type Words = DashboardContent["marketing"];

/** A link's own page (its story). */
export const storyHref = (link: string) => `/dashboard/marketing/link/?id=${encodeURIComponent(link)}`;

const BADGE_CLASS: Record<LinkBadge, string> = {
  top: "bg-accent text-on-accent",
  new: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  quiet: "bg-subtle text-muted",
};

/** The card's frame: the platform's band on top, a gentle rise as it appears and when hovered. */
function Frame({ platform, index, archived, children }: { platform: LinkPlatform; index: number; archived?: boolean; children: ReactNode }) {
  return (
    <m.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE_OUT_SOFT, delay: Math.min(index, 8) * 0.04 }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl border border-border/85 bg-surface shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] transition-shadow hover:shadow-[0_24px_50px_-34px_rgb(var(--c-primary)/0.55)]",
        archived && "opacity-75",
      )}
    >
      <span aria-hidden className={cn("h-1.5 w-full", PLATFORM_STYLE[platform].band)} />
      <div className="flex flex-1 flex-col gap-4 p-5">{children}</div>
    </m.article>
  );
}

/** Money (owners) and the 30-day line, side by side. */
function MoneyAndSpark({ numbers, spark, words }: { numbers: LinkNumbers; spark: readonly number[]; words: Words }) {
  return (
    <div className="flex items-end justify-between gap-3">
      {numbers.paise !== null ? (
        <p className="min-w-0">
          <span className="block font-display text-xl font-semibold tabular-nums text-fg">{formatPaise(numbers.paise, "en")}</span>
          <span className="text-xs text-muted">{words.brought}</span>
        </p>
      ) : (
        <span />
      )}
      <Sparkline values={spark} label={words.spark} />
    </div>
  );
}

/**
 * A saved link: its platform's colour and mark, name and occasion, badges,
 * the mini funnel (visits → chats → bookings), money for owners, the 30-day
 * line, one tip when something's off, and Copy, QR and Share.
 */
export function LinkCard({ card, url, topId, now, index, words }: { card: MarketingLinkCard; url: string; topId: string | null; now: number; index: number; words: Words }) {
  const place = placeOf(card.place);
  const badges = card.archivedAt ? [] : badgesOf(card, topId, now);
  const tip = card.archivedAt ? null : tipOf(card, now);
  return (
    <Frame platform={place.platform} index={index} archived={card.archivedAt !== null}>
      <header className="flex items-start gap-3">
        <PlatformMark platform={place.platform} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{words.places[place.key].label}</p>
          <Link href={storyHref(card.id)} className="mt-0.5 block font-display text-lg font-semibold leading-snug text-fg [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-none">
            {card.name}
          </Link>
          {card.occasion ? (
            <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent-ink">
              <Sparkles className="size-3" aria-hidden />
              {fillTemplate(words.occasion, { name: card.occasion })}
            </p>
          ) : null}
        </div>
        {badges.length > 0 ? (
          <div className="flex shrink-0 flex-col items-end gap-1">
            {badges.map((badge) => (
              <span key={badge} className={cn("whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold", BADGE_CLASS[badge])}>
                {fillTemplate(words.badges[badge], { days: MARKETING_RULES.quietDays })}
              </span>
            ))}
          </div>
        ) : null}
      </header>
      <MiniFunnel numbers={card} words={words} />
      <MoneyAndSpark numbers={card} spark={card.spark} words={words} />
      {tip ? (
        <p className="flex items-start gap-2 rounded-2xl bg-accent/10 px-3 py-2 text-sm text-accent-ink">
          <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
          {words.tips[tip]}
        </p>
      ) : null}
      <div className="mt-auto">
        <LinkActions name={card.name} url={url} words={words} />
      </div>
    </Frame>
  );
}

/** A sent email campaign (owners): when it went, the same funnel, and its campaign and story. */
export function EmailCard({ card, index, words }: { card: EmailLinkCard; index: number; words: Words }) {
  const link = "inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium text-fg transition hover:-translate-y-0.5 hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
  return (
    <Frame platform="email" index={index}>
      <header className="flex items-start gap-3">
        <PlatformMark platform="email" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{fillTemplate(words.sent, { date: formatDayMonth(card.sentAt.slice(0, 10), "en") })}</p>
          <Link href={storyHref(card.link)} className="mt-0.5 block font-display text-lg font-semibold leading-snug text-fg [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-none">
            {card.subject || words.platforms.email}
          </Link>
        </div>
      </header>
      <MiniFunnel numbers={card} words={words} />
      <MoneyAndSpark numbers={card} spark={card.spark} words={words} />
      <div className="mt-auto flex flex-wrap gap-2">
        <Link href={`/dashboard/campaign/?id=${card.id}`} className={link}>
          <ExternalLink className="size-4" aria-hidden />
          {words.actions.openCampaign}
        </Link>
        <Link href={storyHref(card.link)} className={link}>
          {words.actions.story}
        </Link>
      </div>
    </Frame>
  );
}
