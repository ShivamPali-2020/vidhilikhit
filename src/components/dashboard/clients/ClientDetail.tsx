"use client";

import { CalendarPlus, ChevronRight, PencilLine, RotateCw, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { clientsFrom, summaryWithoutBookings } from "@/lib/dashboard/clients";
import { loadClient } from "@/lib/dashboard/client-data";
import { fillTemplate, formatLongDate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, ClientAccountState, ClientRecord, ClientSummary, DashboardBooking, DashboardReview } from "@/types";
import { useDashboard } from "../DashboardShell";
import { TeamNotes } from "../notes/TeamNotes";
import { amountLabel, ContactLinks, dotted, IST, StatusPill } from "../parts";
import { BackLink, Panel } from "../ui/controls";
import { ClientMarketing } from "./ClientMarketing";
import { ClientTypes } from "./ClientTypes";
import { ClientVisits } from "./ClientVisits";
import { ClientPlans } from "../plans/ClientPlans";
import { EditClient } from "./EditClient";

type Load =
  | { status: "waiting" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; summary: ClientSummary; bookings: DashboardBooking[]; birth: BirthDetails | null; account: ClientAccountState; reviews: DashboardReview[]; record: ClientRecord | null };

/** "Asha Patil · 15 August 1994 · 06:45 · Pusad". */
const birthLine = (birth: BirthDetails) => [birth.name, formatLongDate(birth.date, "en"), birth.time, birth.place.name].filter(Boolean).join(" · ");

/**
 * One client (`/dashboard/client/?email=…`): how to reach them, their totals
 * (owners), birth details, every booking (each opens), their website visits
 * made while signed in (`ClientVisits`), the team's private notes, and the
 * reviews they sent. Someone the team added (or gave a plan)
 * who hasn't booked shows from what was saved, with who added them. Owners edit their contact details
 * (`EditClient`), saved on every booking of theirs, their type (Loyal and
 * tags, `ClientTypes`; the team sees it) and their marketing emails
 * (`ClientMarketing`).
 */
export function ClientDetail({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content, isOwner } = useDashboard();
  const [editing, setEditing] = useState(false);
  const c = content.clients.detail;
  const [email, setEmail] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ status: "waiting" });
  const [attempt, setAttempt] = useState(0);

  const readAddress = useEffectEvent(() => {
    const value = new URLSearchParams(window.location.search).get("email")?.trim().toLowerCase() ?? "";
    setEmail(value);
    if (!value) setLoad({ status: "missing" });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!email) return;
    let active = true;
    const now = Date.now();
    loadClient(email).then(
      ({ bookings, profile, account, reviews, record, plan }) => {
        if (!active) return;
        const summary = clientsFrom(bookings, now)[0] ?? summaryWithoutBookings(email, record, plan, isOwner);
        if (!summary) return setLoad({ status: "missing" });
        setLoad({
          status: "ready",
          summary,
          bookings,
          birth: profile?.birth ?? bookings.find((booking) => booking.birth)?.birth ?? record?.birth ?? null,
          account: account ?? (bookings.some((booking) => booking.hasAccount) ? "used" : null),
          reviews,
          record,
        });
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [email, attempt, isOwner]);

  /** Saved: the page follows a corrected email, and loads again. */
  const saved = (next: string) => {
    if (next !== email) window.history.replaceState(null, "", `?email=${encodeURIComponent(next)}`);
    setEditing(false);
    setEmail(next);
    setAttempt((count) => count + 1);
  };

  const back = <BackLink href="/dashboard/clients/" label={c.back} />;

  if (load.status !== "ready") {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "missing" || load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{load.status === "missing" ? c.notFound : content.gate.error}</p>
            {load.status === "error" ? (
              <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
                <RotateCw className="size-4" aria-hidden />
                {content.gate.retry}
              </Button>
            ) : null}
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {c.loading}
          </p>
        )}
      </div>
    );
  }

  const { summary, bookings, birth, account, reviews, record } = load;
  const references = new Map(bookings.map((booking) => [booking.id, booking.reference]));
  const stats = [
    { label: c.stats.sessions, value: String(summary.sessions) },
    { label: c.stats.bookings, value: String(summary.bookings) },
    // Team members see no money.
    ...(summary.paidPaise === null ? [] : [{ label: c.stats.paid, value: formatPaise(summary.paidPaise, "en") }]),
  ];

  return (
    <div className="space-y-5">
      {back}
      <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-gold font-display text-2xl font-bold text-brand-indigo ring-4 ring-brand-gold/15" aria-hidden>
            {Array.from(summary.name)[0]?.toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-2xl font-semibold text-fg sm:text-3xl">{summary.name}</h1>
            <p className="text-sm text-muted [overflow-wrap:anywhere]">
              {[summary.email, summary.phone].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 font-medium text-muted">
                <UserRound className="size-3" aria-hidden />
                {account === "used" ? c.account : account === "ready" ? c.accountReady : bookings.length > 0 ? c.guest : c.noAccount}
              </span>
              <span className="rounded-full bg-subtle px-2 py-0.5 font-medium text-muted">
                {content.booking.languages[summary.locale as keyof typeof content.booking.languages] ?? summary.locale}
              </span>
              <span className="text-muted">{fillTemplate(bookings.length > 0 ? c.since : c.sinceAdded, { date: formatLongDate(summary.firstBooked.slice(0, 10), "en") })}</span>
            </p>
            {record?.addedByName ? (
              <p className="mt-1 text-xs text-muted">{fillTemplate(c.addedBy, { name: record.addedByName, date: formatLongDate(record.createdAt.slice(0, 10), "en") })}</p>
            ) : null}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ContactLinks booking={{ contactPhone: summary.phone, contactEmail: summary.email }} labels={content.booking.contact} />
          <Link href={`/dashboard/booking/new/?email=${encodeURIComponent(summary.email)}`} className={buttonClasses({ variant: "secondary" })}>
            <CalendarPlus className="size-4" aria-hidden />
            {content.newBooking.forClient}
          </Link>
          {isOwner && !editing ? (
            <Button variant="ghost" onClick={() => setEditing(true)}>
              <PencilLine className="size-4" aria-hidden />
              {c.edit.button}
            </Button>
          ) : null}
        </div>
        {editing ? <EditClient key={summary.email} client={summary} onSaved={saved} onClose={() => setEditing(false)} /> : null}
        <dl className={cn("mt-5 grid gap-3", stats.length === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2")}>
          {stats.map((stat) => (
            <div key={stat.label} className={cn("rounded-2xl bg-subtle/70 p-3 sm:p-4", stats.length === 3 && "last:odd:col-span-2 sm:last:odd:col-span-1")}>
              <dt className="text-xs font-medium text-muted">{stat.label}</dt>
              <dd className="mt-1 font-display text-xl font-semibold tabular-nums text-fg sm:text-2xl">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel title={c.bookings}>
            {bookings.length === 0 ? <p className="text-sm text-muted">{c.noBookings}</p> : null}
            <ul className="-my-1 divide-y divide-border empty:hidden">
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <Link
                    href={`/dashboard/booking/?id=${booking.id}`}
                    className="group flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-fg">{formatWeekdayDateTime(booking.startsAt, "en", IST)}</span>
                      <span className="block truncate text-sm text-muted">
                        {dotted(serviceNames[booking.serviceSlug] ?? booking.serviceSlug, amountLabel(booking, content.booking.payment.free), booking.reference)}
                      </span>
                    </span>
                    <StatusPill status={booking.status} labels={content.booking.statuses} />
                    <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          <ClientVisits key={`visits-${summary.email}`} email={summary.email} serviceNames={serviceNames} />
          {birth ? (
            <Panel title={c.birth}>
              <p className="text-sm text-fg">{birthLine(birth)}</p>
            </Panel>
          ) : null}
          <TeamNotes clientEmail={summary.email} references={references} />
          <Panel title={c.reviews}>
            {reviews.length === 0 ? (
              <p className="text-sm text-muted">{c.noReviews}</p>
            ) : (
              <ul className="space-y-3">
                {reviews.map((review) => (
                  <li key={review.id} className="rounded-2xl bg-subtle/70 p-3.5">
                    <p lang={review.lang} className="text-sm text-fg">
                      {review.text}
                    </p>
                    <p className="mt-1 text-xs text-muted">{content.reviews.tabs[review.status]}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <div className="space-y-5 xl:sticky xl:top-8 xl:self-start">
          <ClientTypes key={`types-${summary.email}`} email={summary.email} name={summary.name} sessions={summary.sessions} />
          <ClientPlans key={`plans-${summary.email}`} email={summary.email} />
          {isOwner ? <ClientMarketing key={summary.email} email={summary.email} name={summary.name} /> : null}
        </div>
      </div>
    </div>
  );
}
