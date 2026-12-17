"use client";

import { ChevronRight, HandCoins, Hourglass, Inbox, Plus, RotateCw, Video } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PushToggle } from "@/components/common/app/PushToggle";
import { Button, buttonClasses } from "@/components/common/Button";
import { bookingConfig } from "@/config/booking.config";
import { addDays, localDate } from "@/lib/booking-rules/slots";
import { loadDesk, loadOwedRefunds } from "@/lib/dashboard/dashboard-data";
import { requestStanding } from "@/lib/dashboard/standing";
import { fillTemplate, formatDateTime, formatPaise, formatTime, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking, OwedRefund } from "@/types";
import type { ActionResult } from "./BookingActions";
import { CalendarCard } from "./CalendarCard";
import { INSIGHTS_ON } from "@/config/features.config";
import { PersonJourneyProvider } from "./insights/person/PersonJourney";
import { LiveSummary } from "./live/LiveSummary";
import { useDashboard } from "./DashboardShell";
import { ComboMark, IST, Notice } from "./parts";
import { RequestCard } from "./RequestCard";
import { PageHeader } from "./ui/controls";

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; requests: DashboardBooking[]; upcoming: DashboardBooking[]; links: DashboardBooking[]; owed: OwedRefund[]; loadedAt: number };

const WEEK = 7 * 24 * 3_600_000;

/** One confirmed session in the "Coming up" list. */
function SessionRow({ booking, serviceName }: { booking: DashboardBooking; serviceName: string }) {
  const { content } = useDashboard();
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="w-[4.5rem] shrink-0 font-semibold tabular-nums text-fg">{formatTime(booking.startsAt, "en", IST)}</span>
      <Link href={`/dashboard/booking/?id=${booking.id}`} className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span className="block truncate font-medium text-fg">{booking.contactName}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
          {booking.combo ? <ComboMark compact label={fillTemplate(content.common.comboShort, { count: booking.combo.consultations })} /> : null}
          <span className="truncate">{serviceName}</span>
        </span>
      </Link>
      {booking.meetUrl ? (
        <a
          href={booking.meetUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${content.booking.actions.join}: ${booking.contactName}`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Video className="size-4" aria-hidden />
        </a>
      ) : null}
    </li>
  );
}

/**
 * The dashboard's home: three counts, every request waiting for a decision
 * (soonest deadline first, each with its clash and other requests shown and
 * its actions inline), refunds to send by hand (owners: the gateway refused
 * them), today's and tomorrow's sessions, notifications on this device, and
 * the Google Calendar connection.
 */
export function DashboardHome({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content, firstName, refreshRequests, token, isOwner } = useDashboard();
  const h = content.home;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<ActionResult | null>(null);

  useEffect(() => {
    let active = true;
    // Refunds to send by hand are the owners' (a failure there leaves the rest of the desk showing).
    Promise.all([loadDesk(), isOwner ? loadOwedRefunds().catch(() => []) : []]).then(
      ([desk, owed]) => active && setLoad({ status: "ready", ...desk, owed, loadedAt: Date.now() }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt, isOwner]);

  const reload = () => setAttempt((count) => count + 1);
  const acted = (result: ActionResult) => {
    setNotice(result);
    reload();
    refreshRequests();
  };
  const nameOf = (slug: string) => serviceNames[slug] ?? slug;

  const today = load.status === "ready" ? localDate(load.loadedAt, bookingConfig) : "";
  const tomorrow = today ? addDays(today, 1) : "";
  const dayOf = (booking: DashboardBooking) => localDate(Date.parse(booking.startsAt), bookingConfig);
  const sessions = load.status === "ready" ? load.upcoming : [];
  const groups = [
    { label: h.sessions.today, items: sessions.filter((item) => dayOf(item) === today) },
    { label: h.sessions.tomorrow, items: sessions.filter((item) => dayOf(item) === tomorrow) },
  ].filter((group) => group.items.length > 0);

  const stats =
    load.status === "ready"
      ? [
          { label: h.stats.requests, value: load.requests.length, href: "#requests", highlight: load.requests.length > 0 },
          { label: h.stats.today, value: groups.find((group) => group.label === h.sessions.today)?.items.length ?? 0, href: "#sessions", highlight: false },
          {
            label: h.stats.week,
            value: sessions.filter((item) => Date.parse(item.startsAt) < load.loadedAt + WEEK).length,
            href: "/dashboard/bookings/?tab=upcoming",
            highlight: false,
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? fillTemplate(h.greeting, { name: firstName }) : h.greetingNoName}
        actions={
          <Link href="/dashboard/booking/new/" className={buttonClasses()}>
            <Plus className="size-4" aria-hidden />
            {content.bookings.new}
          </Link>
        }
      />

      {load.status === "ready" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <Link
              key={stat.label}
              href={stat.href}
              className={cn(
                "group relative flex items-center justify-between gap-3 rounded-3xl border p-4 transition-all duration-200 last:odd:col-span-2 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:p-5 sm:last:odd:col-span-1",
                stat.highlight
                  ? "border-accent-ink/45 bg-gradient-to-br from-accent/15 via-surface to-surface shadow-[0_12px_30px_-22px_rgb(var(--c-accent)/0.75)]"
                  : "border-border/85 bg-surface hover:border-accent-ink/40",
              )}
            >
              <div className="min-w-0">
                <span className="block font-display text-3xl font-semibold tabular-nums tracking-tight text-fg sm:text-4xl">{stat.value}</span>
                <span className="mt-1 block truncate text-xs font-medium text-muted sm:text-sm">{stat.label}</span>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-ink" aria-hidden />
            </Link>
          ))}
        </div>
      ) : null}

      {load.status === "loading" ? (
        <p role="status" className="py-16 text-center text-muted">
          {h.loading}
        </p>
      ) : null}
      {load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={reload}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : null}

      {load.status === "ready" ? (
        <>
          {notice ? <Notice text={notice.text} error={notice.error} /> : null}

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <section id="requests" aria-labelledby="requests-title" className="scroll-mt-24 rounded-3xl border border-border/85 bg-surface p-5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="requests-title" className="flex items-center gap-2 font-display text-xl font-semibold text-fg">
                    <Inbox className="size-5 text-accent-ink" aria-hidden />
                    {h.requests.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted">{h.requests.text}</p>
                </div>
                {load.requests.length > 0 ? (
                  <span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-accent px-2 text-xs font-bold tabular-nums text-on-accent">
                    {load.requests.length}
                  </span>
                ) : null}
              </div>
              {load.requests.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-border px-5 py-10 text-center text-muted">{h.requests.empty}</p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {load.requests.map((booking) => (
                    <RequestCard
                      key={booking.id}
                      booking={booking}
                      standing={requestStanding(booking, load.requests, load.upcoming)}
                      serviceName={nameOf(booking.serviceSlug)}
                      now={load.loadedAt}
                      onDone={acted}
                    />
                  ))}
                </ul>
              )}
            </section>

            <div className="space-y-6 xl:sticky xl:top-8 xl:self-start">
              {load.owed.length > 0 ? (
                <section aria-labelledby="owed-title" className="rounded-3xl border border-rose-600/30 bg-rose-600/[0.06] p-5">
                  <h2 id="owed-title" className="flex items-center gap-2 font-display text-xl font-semibold text-fg">
                    <HandCoins className="size-5 text-rose-700 dark:text-rose-300" aria-hidden />
                    {h.owed.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted">{h.owed.text}</p>
                  <ul className="mt-3 divide-y divide-border">
                    {load.owed.map((item) => (
                      <li key={item.id}>
                        <Link href={`/dashboard/booking/?id=${item.bookingId}`} className="flex items-center gap-3 rounded-lg py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-fg">{item.contactName}</span>
                            <span className="block truncate text-sm text-muted">
                              {nameOf(item.serviceSlug)} · {fillTemplate(h.owed.since, { date: formatDateTime(item.createdAt, "en", IST) })}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-rose-700 dark:text-rose-300">{formatPaise(item.amountPaise, "en")}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {load.links.length > 0 ? (
                <section aria-labelledby="links-title" className="rounded-3xl border border-accent-ink/30 bg-accent/[0.06] p-5">
                  <h2 id="links-title" className="flex items-center gap-2 font-display text-xl font-semibold text-fg">
                    <Hourglass className="size-5 text-accent-ink" aria-hidden />
                    {h.links.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted">{h.links.text}</p>
                  <ul className="mt-3 divide-y divide-border">
                    {load.links.map((booking) => (
                      <li key={booking.id}>
                        <Link href={`/dashboard/booking/?id=${booking.id}`} className="block rounded-lg py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                          <span className="block truncate font-medium text-fg">{booking.contactName}</span>
                          <span className="block truncate text-sm text-muted">
                            {nameOf(booking.serviceSlug)} · {formatWeekdayDateTime(booking.startsAt, "en", IST)}
                          </span>
                          {booking.holdExpiresAt ? (
                            <span className="mt-1 inline-flex rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent-ink">
                              {fillTemplate(h.links.until, { time: formatWeekdayDateTime(booking.holdExpiresAt, "en", IST) })}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {INSIGHTS_ON ? (
                <PersonJourneyProvider serviceNames={serviceNames}>
                  <LiveSummary variant="card" serviceNames={serviceNames} />
                </PersonJourneyProvider>
              ) : null}
              <section id="sessions" aria-labelledby="sessions-title" className="scroll-mt-32 rounded-3xl border border-border bg-surface p-5">
                <h2 id="sessions-title" className="font-display text-xl font-semibold text-fg">
                  {h.sessions.title}
                </h2>
                {groups.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">{h.sessions.empty}</p>
                ) : (
                  groups.map((group) => (
                    <div key={group.label} className="mt-4">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink">{group.label}</h3>
                      <ul className="divide-y divide-border">
                        {group.items.map((booking) => (
                          <SessionRow key={booking.id} booking={booking} serviceName={nameOf(booking.serviceSlug)} />
                        ))}
                      </ul>
                    </div>
                  ))
                )}
                <Link
                  href="/dashboard/bookings/?tab=upcoming"
                  className="mt-4 inline-flex items-center gap-0.5 text-sm font-semibold text-accent-ink underline-offset-4 hover:underline"
                >
                  {h.sessions.all}
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              </section>
              <div className="rounded-3xl border border-border bg-surface p-5 empty:hidden">
                <PushToggle labels={content.app.notifications} token={token} locale="en" />
              </div>
              <CalendarCard />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
