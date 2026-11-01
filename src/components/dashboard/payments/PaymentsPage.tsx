"use client";

import { ChevronDown, Download, MessageCircle, RotateCw, Search } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { netPaise, paymentsCsv } from "@/lib/dashboard/clients";
import { istDate, istTime } from "@/lib/dashboard/hours";
import { loadPayments } from "@/lib/dashboard/payments-data";
import { fillTemplate, formatDateTime, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { PaymentEntry, PaymentStatus } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { ChoiceChips } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; payments: PaymentEntry[] };
type Filter = "all" | Exclude<PaymentStatus, "created">;

const TONES: Record<PaymentStatus, string> = {
  created: "bg-subtle text-muted",
  authorized: "bg-accent/15 text-accent-ink",
  captured: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  refunded: "bg-subtle text-muted",
  failed: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
};

/** When a payment happened: charged, else failed, else made. */
const whenOf = (payment: PaymentEntry) => payment.capturedAt ?? payment.failedAt ?? payment.createdAt;
/** The month a payment counts in ("2026-11"), India time. */
const monthOf = (payment: PaymentEntry) => istDate(whenOf(payment)).slice(0, 7);
/** WhatsApp to the client (no message: Siddhesh writes it). */
const whatsappTo = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : null;
};
const monthLabel = (month: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`));

/**
 * Payments (`/dashboard/payments/`, owners only): every Razorpay payment with
 * its client, consultation and refunds; totals for the chosen month (charged,
 * refunded, kept, held now); filters by status and a search; and a CSV of
 * what's shown, for a spreadsheet or the accountant. Attempts that didn't go
 * through have their own filter (left out of All and the totals), with
 * Razorpay's reason and WhatsApp to follow up.
 */
export function PaymentsPage({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const p = content.payments;
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const search = useDeferredValue(query.trim().toLowerCase());

  useEffect(() => {
    let active = true;
    loadPayments().then(
      (payments) => active && setLoad({ status: "ready", payments }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const all = load.status === "ready" ? load.payments : [];
  const months = [...new Set(all.map(monthOf))].sort().reverse();
  const inPeriod = all.filter((payment) => (!month || monthOf(payment) === month) && (!search || [payment.clientName, payment.clientEmail, payment.reference].some((field) => field.toLowerCase().includes(search))));
  const shown = inPeriod.filter((payment) => (filter === "all" ? payment.status !== "failed" : payment.status === filter));
  const failedCount = inPeriod.filter((payment) => payment.status === "failed").length;
  const charged = inPeriod.filter((payment) => payment.status === "captured" || payment.status === "refunded").reduce((sum, payment) => sum + payment.amountPaise, 0);
  const refunded = inPeriod.reduce((sum, payment) => sum + payment.refundedPaise, 0);
  const totals = [
    { label: p.totals.charged, value: charged },
    { label: p.totals.refunded, value: refunded },
    { label: p.totals.net, value: inPeriod.reduce((sum, payment) => sum + netPaise(payment, payment.amountPaise), 0), strong: true },
    { label: p.totals.held, value: all.filter((payment) => payment.status === "authorized").reduce((sum, payment) => sum + payment.amountPaise, 0) },
  ];

  const download = () => {
    // "2026-10-31 22:36" (India time): spreadsheets sort it, and the year is there for the accounts.
    const csv = paymentsCsv(shown, { headers: p.csv.headers, statuses: p.statuses, serviceName: (slug) => serviceNames[slug] ?? slug }, (instant) => `${istDate(instant)} ${istTime(instant)}`);
    const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fillTemplate(p.csv.file, { period: month || p.csv.allTime });
    link.click();
    URL.revokeObjectURL(url);
    toast({ text: fillTemplate(p.exported, { count: shown.length }) });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold text-fg">{p.title}</h1>
          <p className="mt-1 max-w-2xl text-muted">{p.text}</p>
        </div>
        <Button variant="secondary" disabled={shown.length === 0} onClick={download}>
          <Download className="size-4" aria-hidden />
          {p.export}
        </Button>
      </header>

      {load.status === "loading" ? (
        <p role="status" className="py-16 text-center text-muted">
          {p.loading}
        </p>
      ) : load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <NativeSelect
              className="w-48"
              label={p.month}
              value={month}
              onChange={setMonth}
              options={[{ value: "", label: p.allMonths }, ...months.map((value) => ({ value, label: monthLabel(value) }))]}
            />
            <label className="relative min-w-0 flex-1 basis-56">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={p.search}
                aria-label={p.search}
                className="h-12 w-full rounded-2xl border border-border bg-surface pl-11 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>
          </div>

          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {totals.map((total) => (
              <div key={total.label} className={cn("rounded-3xl border p-4", total.strong ? "border-accent-ink/40 bg-accent/10" : "border-border bg-surface")}>
                <dt className="text-xs font-medium text-muted sm:text-sm">{total.label}</dt>
                <dd className="mt-1 font-display text-2xl font-semibold tabular-nums text-fg">{formatPaise(total.value, "en")}</dd>
              </div>
            ))}
          </dl>

          <ChoiceChips
            label={p.title}
            value={filter}
            onChange={setFilter}
            choices={(Object.keys(p.filters) as Filter[]).map((value) => ({
              value,
              label: value === "failed" && failedCount > 0 ? `${p.filters[value]} (${failedCount})` : p.filters[value],
            }))}
          />
          {filter === "failed" ? <p className="-mt-3 text-sm text-muted">{p.failedHint}</p> : null}

          {shown.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{p.empty}</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
              {shown.map((payment) => {
                const expanded = open === payment.id;
                return (
                  <li key={payment.id}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : payment.id)}
                      className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3.5 text-left transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)_7.5rem_7.5rem] sm:px-5"
                    >
                      <span className="hidden text-sm tabular-nums text-muted sm:block">{formatDateTime(whenOf(payment), "en", IST)}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-fg">{payment.clientName}</span>
                        <span className="block truncate text-xs text-muted sm:hidden">{formatDateTime(whenOf(payment), "en", IST)} · {serviceNames[payment.serviceSlug] ?? payment.serviceSlug}</span>
                        <span className="hidden truncate text-xs text-muted sm:block">{payment.clientEmail}</span>
                      </span>
                      <span className="hidden min-w-0 sm:block">
                        <span className="block truncate text-sm text-fg">{serviceNames[payment.serviceSlug] ?? payment.serviceSlug}</span>
                        <span className="block font-mono text-xs text-muted">{payment.reference}</span>
                      </span>
                      <span className="text-right">
                        <span className="block font-semibold tabular-nums text-fg">{formatPaise(payment.amountPaise, "en")}</span>
                        {payment.refundedPaise > 0 ? <span className="block text-xs text-muted">{fillTemplate(p.refunded, { amount: formatPaise(payment.refundedPaise, "en") })}</span> : null}
                      </span>
                      <span className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
                        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[payment.status])}>{p.statuses[payment.status]}</span>
                        <ChevronDown className={cn("size-4 text-muted transition-transform", expanded && "rotate-180")} aria-hidden />
                      </span>
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded ? (
                        <m.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, transition: { duration: 0.12 } }}
                          transition={{ duration: 0.22, ease: EASE_OUT_SOFT }}
                          className="grid gap-3 border-t border-border bg-subtle/40 px-4 py-4 text-sm sm:grid-cols-2 sm:px-5"
                        >
                          <dl className="space-y-1">
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">{content.booking.when}</dt>
                              <dd className="text-right text-fg">{formatWeekdayDateTime(payment.startsAt, "en", IST)}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">{content.booking.payment.method}</dt>
                              <dd className="text-fg">{payment.method ?? "—"}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-muted">{content.booking.payment.razorpay}</dt>
                              <dd className="font-mono text-xs text-fg [overflow-wrap:anywhere]">{payment.razorpayPaymentId ?? "—"}</dd>
                            </div>
                          </dl>
                          <div>
                            {payment.status === "failed" ? (
                              <div className="mb-2 space-y-2">
                                <p className="rounded-2xl bg-rose-600/10 px-3 py-2 text-rose-800 dark:text-rose-200">
                                  {payment.failureReason ? fillTemplate(p.reason, { reason: payment.failureReason }) : p.noReason}
                                </p>
                                {whatsappTo(payment.clientPhone) ? (
                                  <a
                                    href={whatsappTo(payment.clientPhone) ?? undefined}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-brand-whatsapp focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                  >
                                    <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
                                    {p.followUp}
                                  </a>
                                ) : null}
                              </div>
                            ) : null}
                            {payment.refunds.length > 0 ? (
                              <>
                                <p className="font-semibold text-fg">{content.booking.payment.refunds}</p>
                                <ul className="mt-1 space-y-1">
                                  {payment.refunds.map((refund) => (
                                    <li key={refund.id} className="flex justify-between gap-3">
                                      <span className="text-muted">
                                        {formatDateTime(refund.createdAt, "en", IST)}
                                        {refund.reason === "released" ? ` · ${content.booking.payment.released}` : ""}
                                      </span>
                                      <span className="text-fg">
                                        {formatPaise(refund.amountPaise, "en")} · {content.booking.payment.refundStatuses[refund.status]}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </>
                            ) : null}
                            <Link href={`/dashboard/booking/?id=${payment.bookingId}`} className="mt-2 inline-flex text-sm font-semibold text-accent-ink hover:underline">
                              {content.bookings.title} · {payment.reference}
                            </Link>
                          </div>
                        </m.div>
                      ) : null}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
