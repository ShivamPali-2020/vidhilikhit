"use client";

import { CheckCircle2, Clock, CreditCard, MessageCircle, RotateCw, XCircle } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, ButtonLink } from "@/components/common/Button";
import { api } from "@/lib/api/client";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, PublicBooking } from "@/types";
import type { BookingContent } from "./booking.schema";

/** How long the check keeps asking, and how often. */
const LIMIT_MS = 180_000;
const EVERY_MS = 4000;
/** The ring's circumference (radius 26). */
const RING = 2 * Math.PI * 26;

type State = { kind: "checking"; left: number } | { kind: "paid" } | { kind: "failed"; reason: string | null } | { kind: "timeout" };

type PaymentCheckProps = {
  bookingId: string;
  labels: BookingContent["pay"]["check"];
  /** The payment went through: the booking as it is now. */
  onPaid: (booking: PublicBooking) => void;
  /** Pay again (Razorpay's window); without it, `retryHref` (choosing a time again) is offered. */
  onRetry?: () => void;
  retryHref?: string;
  retryLabel?: string;
  /** WhatsApp to Siddhesh about this booking. */
  helpHref: string;
  locale: Locale;
};

/** "2:41" left. */
const minutes = (milliseconds: number) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * "Checking your payment": after Razorpay's window closes (paid, failed, or
 * a UPI payment still on its way), asks the backend every few seconds for up
 * to 3 minutes. The backend asks Razorpay too, so the answer doesn't wait
 * for its webhook. Ends as paid (`onPaid`), failed (Razorpay's reason, Try
 * again), or not heard back yet (Check again).
 */
export function PaymentCheck({ bookingId, labels, onPaid, onRetry, retryHref, retryLabel, helpHref, locale }: PaymentCheckProps) {
  const [state, setState] = useState<State>({ kind: "checking", left: LIMIT_MS });
  const [round, setRound] = useState(0);
  const paid = useEffectEvent(onPaid);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const started = Date.now();
    const clock = window.setInterval(() => {
      setState((current) => (current.kind === "checking" ? { kind: "checking", left: Math.max(0, LIMIT_MS - (Date.now() - started)) } : current));
    }, 1000);
    const ask = async () => {
      try {
        const result = await api.paymentCheck(bookingId);
        if (!active) return;
        if (result.state === "paid") {
          setState({ kind: "paid" });
          paid(result.booking);
          return;
        }
        if (result.state === "failed") {
          setState({ kind: "failed", reason: result.booking.payment?.failureReason ?? null });
          return;
        }
      } catch {
        // A network blip: keep asking.
      }
      if (!active) return;
      if (Date.now() - started >= LIMIT_MS) {
        setState({ kind: "timeout" });
        return;
      }
      timer = window.setTimeout(ask, EVERY_MS);
    };
    void ask();
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(clock);
    };
  }, [bookingId, round]);

  const again = () => {
    setState({ kind: "checking", left: LIMIT_MS });
    setRound((count) => count + 1);
  };

  const done = state.kind !== "checking";
  const title = { checking: labels.checking, paid: labels.paid, failed: labels.failed, timeout: labels.timeout }[state.kind];
  const text = { checking: labels.checkingText, paid: labels.paidText, failed: labels.failedText, timeout: labels.timeoutText }[state.kind];

  return (
    <div role="status" aria-live="polite" className="rounded-3xl border border-border bg-surface px-5 py-7 text-center shadow-sm sm:px-8">
      <div className="relative mx-auto grid size-20 place-items-center">
        {state.kind === "checking" ? (
          <>
            <svg viewBox="0 0 60 60" className="absolute inset-0 size-full -rotate-90" aria-hidden>
              <circle cx="30" cy="30" r="26" fill="none" strokeWidth="4" className="stroke-border" />
              <circle
                cx="30"
                cy="30"
                r="26"
                fill="none"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={RING}
                strokeDashoffset={RING * (1 - state.left / LIMIT_MS)}
                className="stroke-accent transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
              />
            </svg>
            <CreditCard className="size-7 animate-pulse text-accent-ink motion-reduce:animate-none" aria-hidden />
          </>
        ) : (
          <span
            className={cn(
              "grid size-16 place-items-center rounded-full ring-8",
              state.kind === "paid" && "bg-emerald-600 text-white ring-emerald-600/15",
              state.kind === "failed" && "bg-rose-600 text-white ring-rose-600/15",
              state.kind === "timeout" && "bg-accent text-on-accent ring-accent/20",
            )}
          >
            {state.kind === "paid" ? <CheckCircle2 className="size-8" aria-hidden /> : state.kind === "failed" ? <XCircle className="size-8" aria-hidden /> : <Clock className="size-8" aria-hidden />}
          </span>
        )}
      </div>

      <h2 className="mt-4 font-display text-2xl font-semibold text-fg">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-pretty text-sm text-muted">{text}</p>
      {state.kind === "checking" ? (
        <p className="mt-3 text-xs font-medium tabular-nums text-muted">{fillTemplate(labels.left, { time: minutes(state.left) })}</p>
      ) : null}
      {state.kind === "failed" && state.reason ? (
        <p className="mx-auto mt-3 max-w-md rounded-2xl bg-rose-600/10 px-4 py-2.5 text-sm text-rose-800 dark:text-rose-200">
          {fillTemplate(labels.reason, { reason: state.reason })}
        </p>
      ) : null}

      {done && state.kind !== "paid" ? (
        <div className="mt-6 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
          {state.kind === "timeout" ? (
            <Button onClick={again}>
              <RotateCw className="size-4" aria-hidden />
              {labels.checkAgain}
            </Button>
          ) : onRetry ? (
            <Button onClick={onRetry}>
              <RotateCw className="size-4" aria-hidden />
              {labels.retry}
            </Button>
          ) : retryHref ? (
            <ButtonLink href={retryHref} locale={locale}>
              {retryLabel ?? labels.retry}
            </ButtonLink>
          ) : null}
          <a
            href={helpHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border px-5 text-sm font-medium text-fg transition-colors hover:border-brand-whatsapp focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
            {labels.help}
          </a>
        </div>
      ) : null}
    </div>
  );
}
