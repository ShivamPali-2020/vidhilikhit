"use client";

import { CalendarCheck2, CalendarX2, Inbox, Loader2, Mail, MessageCircle, Phone, Video } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate, formatClockTime, formatDateTime, formatLongDate, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, BirthDetails, GoogleStatusResponse, Locale, OwnerBooking, UiDictionary } from "@/types";

type OwnerDeskProps = {
  pending: OwnerBooking[];
  upcoming: OwnerBooking[];
  content: AccountContent["account"]["owner"];
  serviceNames: Record<string, string>;
  /** AM/PM words for birth times. */
  picker: UiDictionary["tools"]["form"]["picker"];
  locale: Locale;
  token: string;
  /** Something changed: load the account again. */
  onChange: () => void;
};

type Calendar = { status: "loading" } | { status: "off" } | { status: "error" } | ({ status: "ready" } & GoogleStatusResponse);

type GoogleResult = keyof AccountContent["account"]["owner"]["calendar"]["results"];

const IST = "Asia/Kolkata";
const RESULTS: readonly GoogleResult[] = ["connected", "denied", "missing_scope", "failed"];

/** "Asha · 15 August 1994 · 6:45 AM · Pusad". */
const birthLine = (birth: BirthDetails, locale: Locale, picker: UiDictionary["tools"]["form"]["picker"]) =>
  [birth.name, formatLongDate(birth.date, locale), formatClockTime(birth.time, picker), birth.place.name].filter(Boolean).join(" · ");

/**
 * The owner's desk on the account page (owner and admins): the Google
 * Calendar connection (busy times and Meet links), every booking waiting to
 * be confirmed — soonest deadline first, with all the client gave — and the
 * confirmed sessions to come. Confirming charges the held payment and sends
 * the Meet link; declining releases it, with an optional note; a confirmed
 * session can still be cancelled with a full refund.
 */
export function OwnerDesk({ pending, upcoming, content, serviceNames, picker, locale, token, onChange }: OwnerDeskProps) {
  const noteId = useId();
  const [calendar, setCalendar] = useState<Calendar>({ status: "loading" });
  const [calendarAttempt, setCalendarAttempt] = useState(0);
  const [connecting, setConnecting] = useState(false);
  const [googleResult, setGoogleResult] = useState<GoogleResult | null>(null);
  const [declining, setDeclining] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    api.googleStatus(token).then(
      (status) => active && setCalendar({ status: "ready", ...status }),
      (error: unknown) => active && setCalendar({ status: error instanceof ApiError && error.status === 503 ? "off" : "error" }),
    );
    return () => {
      active = false;
    };
  }, [token, calendarAttempt]);

  // Back from Google: show how it went and tidy `?google=` out of the address.
  const readResult = useEffectEvent(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("google");
    if (!result) return;
    setGoogleResult(RESULTS.find((item) => item === result) ?? "failed");
    url.searchParams.delete("google");
    window.history.replaceState(null, "", url.toString());
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readResult());
    return () => cancelAnimationFrame(frame);
  }, []);

  const connect = async () => {
    setConnecting(true);
    try {
      const url = new URL(window.location.href);
      url.hash = "owner-desk";
      const { url: consent } = await api.googleConnect(url.toString(), token);
      window.location.assign(consent);
    } catch {
      setConnecting(false);
      setGoogleResult("failed");
    }
  };

  const disconnect = async () => {
    setConnecting(true);
    try {
      await api.googleDisconnect(token);
    } finally {
      setConnecting(false);
      setCalendarAttempt((count) => count + 1);
    }
  };

  const act = async (booking: OwnerBooking, action: "confirm" | "decline") => {
    setBusy(booking.id);
    setNotice(null);
    try {
      if (action === "confirm") {
        const result = await api.confirmBooking(booking.id, token);
        const text =
          result.calendar === "added" ? content.done.confirmed : result.calendar === "failed" ? content.done.confirmedCalendarFailed : content.done.confirmedNoMeet;
        setNotice({ text, error: false });
      } else {
        await api.declineBooking(booking.id, note.trim(), token);
        setNotice({ text: booking.status === "confirmed" ? content.done.refunded : content.done.declined, error: false });
        setDeclining(null);
        setNote("");
      }
      onChange();
    } catch (error) {
      setNotice({ text: error instanceof ApiError && error.code === "capture_failed" ? error.message : content.error, error: true });
    } finally {
      setBusy(null);
    }
  };

  const contactLinks = (booking: OwnerBooking) => {
    const digits = booking.contactPhone.replace(/\D/g, "");
    return (
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {digits ? (
          <>
            <a href={`tel:${booking.contactPhone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-fg hover:border-accent-ink/50">
              <Phone className="size-3.5 text-accent-ink" aria-hidden />
              {content.call}
            </a>
            <a
              href={`https://wa.me/${digits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-fg hover:border-brand-whatsapp"
            >
              <MessageCircle className="size-3.5 text-brand-whatsapp" aria-hidden />
              {content.whatsapp}
            </a>
          </>
        ) : null}
        <a href={`mailto:${booking.contactEmail}`} className="inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full border border-border px-3 text-fg hover:border-accent-ink/50">
          <Mail className="size-3.5 shrink-0 text-accent-ink" aria-hidden />
          <span className="truncate [overflow-wrap:anywhere]">{booking.contactEmail}</span>
        </a>
      </div>
    );
  };

  const declinePanel = (booking: OwnerBooking) => (
    <div className="mt-3 rounded-2xl border border-border bg-subtle p-4">
      {booking.status === "awaiting_approval" ? (
        <>
          <label htmlFor={noteId} className={labelClass}>
            {content.declineNote}
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={content.declineNotePlaceholder}
            maxLength={400}
            rows={2}
            className={cn(fieldClass, "min-h-20 resize-y")}
          />
        </>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => act(booking, "decline")}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
        >
          {busy === booking.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {booking.status === "confirmed" ? content.cancelRefundConfirm : content.declineConfirm}
        </button>
        <button
          type="button"
          onClick={() => setDeclining(null)}
          className="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-medium text-fg hover:bg-surface"
        >
          {content.back}
        </button>
      </div>
    </div>
  );

  return (
    <section id="owner-desk" aria-labelledby="owner-desk-title" className="scroll-mt-24 rounded-[2rem] border border-accent-ink/25 bg-surface p-5 md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="owner-desk-title" className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
            <Inbox className="size-5 text-accent-ink" aria-hidden />
            {content.title}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">{content.text}</p>
        </div>
      </div>

      {/* Google Calendar */}
      <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {calendar.status === "ready" && calendar.connected ? (
            <CalendarCheck2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          ) : (
            <CalendarX2 className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
          )}
          <div className="min-w-0">
            <p className="font-semibold text-fg">{content.calendar.title}</p>
            <p className="text-sm text-muted [overflow-wrap:anywhere]">
              {calendar.status === "loading"
                ? content.working
                : calendar.status === "off"
                  ? content.calendar.notSetUp
                  : calendar.status === "error"
                    ? content.error
                    : calendar.connected
                      ? fillTemplate(content.calendar.connected, { email: calendar.email ?? "" })
                      : content.calendar.notConnected}
            </p>
            {googleResult ? (
              <p role="status" className={cn("mt-1 text-sm font-medium", googleResult === "connected" ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300")}>
                {content.calendar.results[googleResult]}
              </p>
            ) : null}
          </div>
        </div>
        {calendar.status === "ready" ? (
          <div className="flex shrink-0 gap-2">
            <Button size="md" variant={calendar.connected ? "secondary" : "primary"} disabled={connecting} onClick={connect}>
              {connecting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {connecting ? content.calendar.opening : calendar.connected ? content.calendar.reconnect : content.calendar.connect}
            </Button>
            {calendar.connected ? (
              <Button size="md" variant="ghost" disabled={connecting} onClick={disconnect}>
                {content.calendar.disconnect}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {notice ? (
        <p role={notice.error ? "alert" : "status"} className={cn("mt-4 rounded-2xl px-4 py-3 text-sm", notice.error ? "bg-rose-600/10 text-rose-800 dark:text-rose-200" : "bg-emerald-600/10 text-emerald-800 dark:text-emerald-200")}>
          {notice.text}
        </p>
      ) : null}

      {/* To confirm */}
      <h3 className="mt-6 font-display text-lg font-semibold text-fg">
        {content.toConfirm} {pending.length > 0 ? <span className="ml-1 rounded-full bg-accent/15 px-2 py-0.5 text-sm text-accent-ink">{pending.length}</span> : null}
      </h3>
      {pending.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{content.noneToConfirm}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {pending.map((booking) => (
            <li key={booking.id} className="rounded-2xl border border-border bg-bg p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-fg">{booking.contactName}</p>
                  <p className="text-sm text-fg">
                    {serviceNames[booking.serviceSlug] ?? booking.serviceSlug} · {formatDateTime(booking.startsAt, locale, IST)}
                  </p>
                </div>
                {booking.confirmBy ? (
                  <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent-ink">
                    {fillTemplate(content.confirmBy, { deadline: formatDateTime(booking.confirmBy, locale, IST) })}
                  </span>
                ) : null}
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                {booking.birth ? (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">{content.birth}</dt>
                    <dd className="min-w-0 text-fg">{birthLine(booking.birth, locale, picker)}</dd>
                  </div>
                ) : null}
                {booking.partner ? (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">{content.partner}</dt>
                    <dd className="min-w-0 text-fg">{birthLine(booking.partner, locale, picker)}</dd>
                  </div>
                ) : null}
                {booking.address ? (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">{content.property}</dt>
                    <dd className="min-w-0 whitespace-pre-line text-fg">{booking.address}</dd>
                  </div>
                ) : null}
                {booking.question ? (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">{content.question}</dt>
                    <dd className="min-w-0 whitespace-pre-line text-fg">{booking.question}</dd>
                  </div>
                ) : null}
              </dl>
              <p className="mt-2 text-xs text-muted">
                {booking.reference} · {fillTemplate(content.held, { amount: formatPaise(booking.amountPaise, locale) })}
              </p>
              {contactLinks(booking)}
              {declining === booking.id ? (
                declinePanel(booking)
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="md" disabled={busy !== null} onClick={() => act(booking, "confirm")}>
                    {busy === booking.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {busy === booking.id ? content.working : content.confirm}
                  </Button>
                  <Button
                    size="md"
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => {
                      setDeclining(booking.id);
                      setNote("");
                    }}
                  >
                    {content.decline}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Upcoming */}
      <h3 className="mt-7 font-display text-lg font-semibold text-fg">{content.upcoming}</h3>
      {upcoming.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{content.noneUpcoming}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-bg">
          {upcoming.map((booking) => (
            <li key={booking.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-fg">
                    {formatDateTime(booking.startsAt, locale, IST)} · {booking.contactName}
                  </p>
                  <p className="text-sm text-muted">
                    {serviceNames[booking.serviceSlug] ?? booking.serviceSlug} · {booking.contactPhone}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {booking.meetUrl ? (
                    <a
                      href={booking.meetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-700 px-3 text-sm font-medium text-white hover:bg-emerald-800"
                    >
                      <Video className="size-4" aria-hidden />
                      {content.join}
                    </a>
                  ) : null}
                  {declining !== booking.id ? (
                    <button
                      type="button"
                      onClick={() => setDeclining(booking.id)}
                      className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-rose-700 hover:bg-rose-600/10 dark:text-rose-300"
                    >
                      {content.cancelRefund}
                    </button>
                  ) : null}
                </div>
              </div>
              {declining === booking.id ? declinePanel(booking) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
