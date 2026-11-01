"use client";

import { ArrowLeft, Copy, Hourglass, Loader2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { firstNameOf } from "@/lib/account/me";
import { api } from "@/lib/api/client";
import { fillTemplate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import type { DashboardBooking } from "@/types";
import type { ActionResult } from "./BookingActions";
import { useDashboard } from "./DashboardShell";
import { IST, Notice } from "./parts";
import { useToast } from "./ui/Toaster";

const pillClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-brand-whatsapp focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const dangerButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-rose-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60";

/**
 * A booking the team made with a payment link, not paid yet (on its booking
 * page): the link to the client's booking page, where they pay, with Copy and
 * Send on WhatsApp (in the client's language, one tap, free), the deadline,
 * and Cancel booking (the time is let go; the client isn't emailed).
 */
export function PaymentLinkCard({ booking, onDone }: { booking: DashboardBooking; onDone: (result: ActionResult) => void }) {
  const { token, content } = useDashboard();
  const t = content.booking.paymentLink;
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  const locale = booking.locale === "hi" || booking.locale === "mr" ? booking.locale : "en";
  const link = `${window.location.origin}/${locale}/book/status/?id=${booking.id}`;
  const deadline = booking.holdExpiresAt ?? booking.startsAt;
  const digits = booking.contactPhone.replace(/\D/g, "");
  // Team members don't see the amount; their message leaves it out (the link's page shows it).
  const whatsapp = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(
        fillTemplate((booking.amountPaise === null ? t.messageTeam : t.message)[locale], {
          name: firstNameOf(booking.contactName),
          time: formatWeekdayDateTime(booking.startsAt, locale, IST),
          amount: booking.amountPaise === null ? "" : formatPaise(booking.amountPaise, locale),
          link,
          deadline: formatWeekdayDateTime(deadline, locale, IST),
        }),
      )}`
    : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast({ text: t.copied });
    } catch {
      toast({ text: content.booking.errors.generic, tone: "error" });
    }
  };

  const cancel = async () => {
    setBusy(true);
    setProblem(false);
    try {
      await api.declineBooking(booking.id, "", token);
      onDone({ text: t.cancelled, error: false });
    } catch {
      setProblem(true);
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-accent-ink/30 bg-accent/[0.08] p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-indigo text-brand-gold">
          <Hourglass className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">{t.title}</p>
          <p className="mt-0.5 text-sm text-muted">{fillTemplate(t.text, { name: firstNameOf(booking.contactName), time: formatWeekdayDateTime(deadline, "en", IST) })}</p>
        </div>
      </div>
      <p className="mt-3 rounded-xl bg-surface px-3 py-2 font-mono text-xs text-fg [overflow-wrap:anywhere]">{link.replace(/^https?:\/\//, "")}</p>
      {cancelling ? (
        <div className="mt-3 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4">
          <p className="text-sm text-fg">{t.cancelText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={cancel} className={dangerButton}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {busy ? content.booking.actions.working : t.cancelConfirm}
            </button>
            <Button variant="ghost" disabled={busy} onClick={() => setCancelling(false)}>
              <ArrowLeft className="size-4" aria-hidden />
              {content.booking.actions.back}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={pillClass}>
              <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
              {t.whatsapp}
            </a>
          ) : null}
          <Button variant="secondary" onClick={copy}>
            <Copy className="size-4" aria-hidden />
            {t.copy}
          </Button>
          <Button variant="ghost" className="text-rose-700 hover:bg-rose-600/10 dark:text-rose-300" onClick={() => setCancelling(true)}>
            {t.cancel}
          </Button>
        </div>
      )}
      {problem ? (
        <div className="mt-3">
          <Notice text={content.booking.errors.generic} error />
        </div>
      ) : null}
    </div>
  );
}
