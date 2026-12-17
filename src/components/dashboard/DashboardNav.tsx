"use client";

import { BadgePercent, CalendarDays, ChartColumn, CalendarRange, Clock3, Contact, Crown, ExternalLink, FileText, House, LayoutGrid, Link2, LogOut, Megaphone, MessageSquareQuote, Radio, Settings2, Sparkles, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { InstallApp } from "@/components/common/app/InstallApp";
import { Logo } from "@/components/common/logo/Logo";
import { PublishCard } from "./publish/PublishControls";
import { INSIGHTS_ON } from "@/config/features.config";
import { i18nConfig } from "@/config/i18n.config";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardContent } from "./dashboard.schema";

type NavKey = "home" | "calendar" | "bookings" | "clients" | "campaigns" | "offers" | "plans" | "marketing" | "insights" | "live" | "availability" | "services" | "pages" | "reviews" | "team" | "settings";

/** What the navigation counts: requests to confirm (on Bookings), reviews waiting (on Reviews), people on the website now (on Live, green). */
export type NavCounts = { bookings: number; reviews: number; live: number };

type NavItem = {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  group: keyof DashboardContent["nav"]["groups"];
  /** Whether a path belongs to this item. */
  matches: (path: string) => boolean;
  /** Which count shows on it. */
  badge?: keyof NavCounts;
  /** Only owners see it (the team, the business settings, marketing emails). */
  ownerOnly?: true;
  /** Not shown on this build (Insights in production until it's ready, `INSIGHTS_ON`). */
  off?: boolean;
};

/** Every page of the dashboard, in order; phones show the first three in the tab bar and the rest under More. */
const NAV: readonly NavItem[] = [
  { key: "home", href: "/dashboard/", icon: House, group: "work", matches: (path) => path === "/dashboard" || path === "/dashboard/" },
  { key: "calendar", href: "/dashboard/calendar/", icon: CalendarRange, group: "work", matches: (path) => path.startsWith("/dashboard/calendar") },
  { key: "bookings", href: "/dashboard/bookings/", icon: CalendarDays, group: "work", badge: "bookings", matches: (path) => path.startsWith("/dashboard/booking") },
  { key: "clients", href: "/dashboard/clients/", icon: Contact, group: "work", matches: (path) => path.startsWith("/dashboard/client") },
  { key: "campaigns", href: "/dashboard/campaigns/", icon: Megaphone, group: "work", ownerOnly: true, matches: (path) => path.startsWith("/dashboard/campaign") },
  { key: "offers", href: "/dashboard/offers/", icon: BadgePercent, group: "work", ownerOnly: true, matches: (path) => path.startsWith("/dashboard/offer") },
  // The team sees who has a plan and changes credits; plans and prices are the owners'.
  { key: "plans", href: "/dashboard/plans/", icon: Crown, group: "work", matches: (path) => path.startsWith("/dashboard/plan") || path.startsWith("/dashboard/subscription") },
  // Everyone makes links and sees what they brought; the database leaves money and email campaigns out for the team.
  { key: "marketing", href: "/dashboard/marketing/", icon: Link2, group: "work", matches: (path) => path.startsWith("/dashboard/marketing") },
  // Everyone sees Insights; the database leaves money out for the team.
  { key: "insights", href: "/dashboard/insights/", icon: ChartColumn, group: "work", off: !INSIGHTS_ON, matches: (path) => path.startsWith("/dashboard/insights") },
  // Who's on the website now and recent visitors (with Insights); everyone sees it, there's no money in it.
  { key: "live", href: "/dashboard/live/", icon: Radio, group: "work", badge: "live", off: !INSIGHTS_ON, matches: (path) => path.startsWith("/dashboard/live") },
  { key: "availability", href: "/dashboard/availability/", icon: Clock3, group: "setup", matches: (path) => path.startsWith("/dashboard/availability") },
  { key: "services", href: "/dashboard/services/", icon: Sparkles, group: "website", matches: (path) => path.startsWith("/dashboard/service") || path.startsWith("/dashboard/combo") },
  { key: "pages", href: "/dashboard/pages/", icon: FileText, group: "website", matches: (path) => path.startsWith("/dashboard/page") },
  { key: "reviews", href: "/dashboard/reviews/", icon: MessageSquareQuote, group: "website", badge: "reviews", matches: (path) => path.startsWith("/dashboard/reviews") },
  { key: "team", href: "/dashboard/team/", icon: Users, group: "setup", ownerOnly: true, matches: (path) => path.startsWith("/dashboard/team") },
  { key: "settings", href: "/dashboard/settings/", icon: Settings2, group: "setup", ownerOnly: true, matches: (path) => path.startsWith("/dashboard/settings") },
];

const TAB_COUNT = 3;

/** The pages this person may open: everything for owners, no owners-only pages for team members. */
const navFor = (isOwner: boolean) => NAV.filter((item) => !item.off && (isOwner || !item.ownerOnly));

/** A badge's spoken label: "2 to confirm", "1 waiting", "3 on the website now". */
const badgeLabel = (badge: keyof NavCounts, counts: NavCounts, content: DashboardContent) =>
  fillTemplate(badge === "bookings" ? content.nav.requestsBadge : badge === "live" ? content.nav.liveBadge : content.nav.reviewsBadge, { count: counts[badge] });
/** A badge's colour: gold for something to do, green for people on the website now (Live). */
const badgeTone = (badge: keyof NavCounts) => (badge === "live" ? "bg-emerald-600 text-white" : "bg-accent text-on-accent");
const siteHome = `/${i18nConfig.defaultLocale}/`;

type NavProps = {
  content: DashboardContent;
  counts: NavCounts;
  person: { name: string; email: string; initial: string };
  signingOut: boolean;
  onSignOut: () => void;
  isOwner: boolean;
};

/** The gold count on Bookings and Reviews, the green one on Live. */
function Badge({ count, label, tone }: { count: number; label: string; tone: string }) {
  if (count <= 0) return null;
  return (
    <span className={cn("ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums", tone)}>
      <span aria-hidden>{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

const itemClass = (current: boolean) =>
  cn(
    "group flex h-9 items-center gap-2.5 rounded-2xl px-3 text-sm font-medium transition-colors duration-200",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
    current ? "bg-primary text-on-primary shadow-[0_10px_30px_-16px_rgb(var(--c-primary)/0.8)]" : "text-muted hover:bg-subtle hover:text-fg",
  );

/**
 * Computers (from `lg`): a sidebar with the pages in groups, the request
 * count on Bookings, the publish card when saved changes aren't live, and the
 * signed-in person with Sign out at the foot.
 */
export function DashboardSidebar({ content, counts, person, signingOut, onSignOut, isOwner }: NavProps) {
  const pathname = usePathname();
  const groups = Object.entries(content.nav.groups) as [NavItem["group"], string][];
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-surface/70 backdrop-blur lg:flex">
      <Link
        href="/dashboard/"
        className="mx-3 mt-2 flex items-center gap-2.5 rounded-2xl px-3 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Logo variant="mark" className="size-8 shrink-0" />
        <span className="font-display text-lg font-semibold text-fg">{content.brand}</span>
      </Link>
      <nav aria-label={content.nav.label} className="mt-2 flex-1 space-y-2 overflow-y-auto px-3 pb-1">
        {groups.map(([group, title]) => (
          <div key={group}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{title}</p>
            <ul className="mt-0.5 space-y-0.5">
              {navFor(isOwner).filter((item) => item.group === group).map((item) => {
                const current = item.matches(pathname);
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <Link href={item.href} aria-current={current ? "page" : undefined} className={itemClass(current)}>
                      <Icon className={cn("size-[1.1rem] shrink-0", current ? "" : "text-accent-ink")} aria-hidden />
                      {content.nav[item.key]}
                      {item.badge ? <Badge count={counts[item.badge]} label={badgeLabel(item.badge, counts, content)} tone={badgeTone(item.badge)} /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <PublishCard />
      <div className="space-y-0.5 border-t border-border p-2">
        <InstallApp labels={content.app} look="row" />
        <a href={siteHome} className={itemClass(false)}>
          <ExternalLink className="size-[1.1rem] shrink-0 text-accent-ink" aria-hidden />
          {content.nav.site}
        </a>
        <div className="flex items-center gap-2.5 rounded-2xl px-3 py-1.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-gold font-display font-bold text-brand-indigo">{person.initial}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-fg">{person.name || person.email}</span>
            {person.name ? <span className="block truncate text-xs text-muted">{person.email}</span> : null}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            aria-label={content.nav.signOut}
            title={content.nav.signOut}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  );
}

const TAB_CLASS = "relative flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors";

/**
 * Phones and tablets (below `lg`): a tab bar with Home, Bookings and
 * Availability, and More, which opens a sheet with the other pages, the
 * website and Sign out.
 */
export function DashboardTabBar({ content, counts, person, signingOut, onSignOut, isOwner }: NavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pages = navFor(isOwner);
  const tabs = pages.slice(0, TAB_COUNT);
  const rest = pages.slice(TAB_COUNT);
  const moreCurrent = rest.some((item) => item.matches(pathname));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.classList.toggle("overflow-hidden", open);
    return () => document.documentElement.classList.remove("overflow-hidden");
  }, [open]);

  // Moving to another page closes the sheet.
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    if (open) setOpen(false);
  }

  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) setOpen(false);
  };

  return (
    <>
      <nav
        aria-label={content.nav.label}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-stretch justify-around">
          {tabs.map((item) => {
            const current = item.matches(pathname);
            const Icon = item.icon;
            return (
              <li key={item.key} className="flex-1">
                <Link href={item.href} aria-current={current ? "page" : undefined} className={cn(TAB_CLASS, current ? "text-accent-ink" : "text-muted hover:text-fg")}>
                  <span className="relative">
                    <Icon className="size-5" aria-hidden />
                    {item.badge && counts[item.badge] > 0 ? (
                      <span className={cn("absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums", badgeTone(item.badge))}>
                        <span aria-hidden>{counts[item.badge]}</span>
                        <span className="sr-only">{badgeLabel(item.badge, counts, content)}</span>
                      </span>
                    ) : null}
                  </span>
                  {content.nav[item.key]}
                  {current ? <span aria-hidden className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-accent" /> : null}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={cn(TAB_CLASS, moreCurrent ? "text-accent-ink" : "text-muted hover:text-fg")}
            >
              <span className="relative">
                <LayoutGrid className="size-5" aria-hidden />
                {rest.some((item) => item.badge && item.badge !== "live" && counts[item.badge] > 0) ? (
                  <span aria-hidden className="absolute -right-1 -top-1 size-2 rounded-full bg-accent" />
                ) : rest.some((item) => item.badge === "live") && counts.live > 0 ? (
                  <span aria-hidden className="absolute -right-1 -top-1 size-2 rounded-full bg-emerald-500" />
                ) : null}
              </span>
              {content.nav.more}
              {moreCurrent ? <span aria-hidden className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-accent" /> : null}
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onClick={onBackdrop}
        aria-label={content.nav.more}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-none w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-brand-indigo/45 backdrop:backdrop-blur-[3px] lg:hidden"
      >
        <div className="mx-auto max-w-xl rounded-t-[1.75rem] border-t border-border bg-bg px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-30px_80px_-40px_rgb(var(--c-primary)/0.6)] motion-safe:animate-sheet-up">
          <span aria-hidden className="mx-auto block h-1.5 w-10 rounded-full bg-border" />
          <div className="mt-3 flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-gold font-display text-lg font-bold text-brand-indigo ring-4 ring-brand-gold/15">
              {person.initial}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-lg font-semibold text-fg">{person.name || person.email}</span>
              {person.name ? <span className="block truncate text-sm text-muted">{person.email}</span> : null}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={content.nav.close}
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <ul className="mt-5 grid grid-cols-3 gap-2">
            {[...rest].map((item) => {
              const Icon = item.icon;
              const current = item.matches(pathname);
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={current ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      current ? "border-accent-ink/40 bg-accent/10 text-fg" : "border-border bg-surface text-fg hover:border-accent-ink/40",
                    )}
                  >
                    <span className="relative grid size-10 place-items-center rounded-xl bg-brand-indigo text-brand-gold">
                      <Icon className="size-5" aria-hidden />
                      {item.badge && counts[item.badge] > 0 ? (
                        <span className={cn("absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums", badgeTone(item.badge))}>
                          <span aria-hidden>{counts[item.badge]}</span>
                          <span className="sr-only">{badgeLabel(item.badge, counts, content)}</span>
                        </span>
                      ) : null}
                    </span>
                    {content.nav[item.key]}
                  </Link>
                </li>
              );
            })}
            <li>
              <a
                href={siteHome}
                className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface px-2 py-4 text-center text-sm font-medium text-fg transition-colors hover:border-accent-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="grid size-10 place-items-center rounded-xl bg-subtle text-accent-ink">
                  <ExternalLink className="size-5" aria-hidden />
                </span>
                {content.nav.site}
              </a>
            </li>
          </ul>
          <InstallApp labels={content.app} look="row" className="mt-3 border border-border bg-surface" />
          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border text-sm font-medium text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            <LogOut className="size-4" aria-hidden />
            {content.nav.signOut}
          </button>
        </div>
      </dialog>
    </>
  );
}
