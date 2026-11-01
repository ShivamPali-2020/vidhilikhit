"use client";

import { ArrowLeft, Copy, Link2, Loader2, MessageCircle, Video } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { ApiError, api } from "@/lib/api/client";
import { meetLink } from "@/lib/booking-rules/meet";
import { firstNameOf } from "@/lib/account/me";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import type { DashboardBooking } from "@/types";
import type { ActionResult } from "./BookingActions";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { IST } from "./parts";
import { useToast } from "./ui/Toaster";

const joinClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-emerald-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
const pillClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-brand-whatsapp focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/**
 * WhatsApp to the client with their session time and Meet link, in their
 * language, ready to send (sending it is one tap, and free); null without a
 * phone number.
 */
const whatsappMessage = (booking: DashboardBooking, meet: string, message: DashboardContent["booking"]["meeting"]["message"]): string | null => {
  const digits = booking.contactPhone.replace(/\D/g, "");
  if (!digits) return null;
  const locale = booking.locale === "hi" || booking.locale === "mr" ? booking.locale : "en";
  const text = fillTemplate(message[locale], {
    name: firstNameOf(booking.contactName),
    time: formatWeekdayDateTime(booking.startsAt, locale, IST),
    meet,
    link: `${window.location.origin}/${locale}/book/status/?id=${booking.id}`,
  });
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

/**
 * The meeting link of a confirmed session that hasn't ended, on its booking
 * page. With a link: Join Meet, Copy and Send on WhatsApp. Without one
 * (confirmed before Google Calendar was connected, or making the event
 * failed): Add Google Meet, or paste a Meet link; either way the client is
 * emailed it at once.
 */
export function MeetingCard({ booking, onDone }: { booking: DashboardBooking; onDone: (result: ActionResult) => void }) {
  const { token, content } = useDashboard();
  const t = content.booking.meeting;
  const toast = useToast();
  const fieldId = useId();
  const [pasting, setPasting] = useState(false);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (booking.meetUrl) {
    const meet = booking.meetUrl;
    const whatsapp = whatsappMessage(booking, meet, t.message);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(meet);
        toast({ text: t.copied });
      } catch {
        toast({ text: content.booking.errors.generic, tone: "error" });
      }
    };
    return (
      <div className="rounded-2xl border border-emerald-600/25 bg-emerald-600/[0.06] p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-700 text-white">
            <Video className="size-4" aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-sm font-semibold text-fg">{t.title}</p>
          <button
            type="button"
            onClick={copy}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-accent-ink transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Copy className="size-4" aria-hidden />
            {t.copy}
          </button>
        </div>
        <p className="mt-3 rounded-xl bg-surface px-3 py-2 font-mono text-sm text-fg [overflow-wrap:anywhere]">{meet.replace(/^https:\/\//, "")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={meet} target="_blank" rel="noopener noreferrer" className={joinClass}>
            <Video className="size-4" aria-hidden />
            {content.booking.actions.join}
          </a>
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={pillClass}>
              <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
              {t.whatsapp}
            </a>
          ) : null}
        </div>
        <p className="mt-3 text-xs text-muted">{t.shared}</p>
      </div>
    );
  }

  const add = async (url?: string) => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await api.addMeet(booking.id, token, url);
      onDone({ text: result.calendar === "pasted" ? t.pasted : t.added, error: false });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : "";
      setProblem(
        code === "not_connected" ? t.notConnected : code === "calendar_failed" || code === "meet_missing" ? t.failed : code === "bad_meet_link" ? t.badLink : content.booking.errors.generic,
      );
      // A Meet that can't be made here: pasting one is the way on.
      if (code === "not_connected" || code === "meet_missing") setPasting(true);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const url = meetLink(link);
    if (!url) {
      setProblem(t.badLink);
      return;
    }
    void add(url);
  };

  return (
    <div className="rounded-2xl border border-dashed border-accent-ink/40 bg-accent/[0.06] p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-fg">
        <Video className="size-4 text-accent-ink" aria-hidden />
        {t.noneTitle}
      </p>
      <p className="mt-1 text-sm text-muted">{t.noneText}</p>

      {pasting ? (
        <form
          className="mt-4"
          // Links are checked here (pasted ones often lack https://, which the browser's own check refuses).
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label htmlFor={fieldId} className={labelClass}>
            {t.pasteLabel}
          </label>
          <input
            id={fieldId}
            type="url"
            inputMode="url"
            autoComplete="off"
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setProblem(null);
            }}
            placeholder={t.pastePlaceholder}
            aria-invalid={problem === t.badLink || undefined}
            className={fieldClass}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !link.trim()}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
              {busy ? t.adding : t.save}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setPasting(false);
                setProblem(null);
              }}
            >
              <ArrowLeft className="size-4" aria-hidden />
              {t.back}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void add()}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Video className="size-4" aria-hidden />}
            {busy ? t.adding : t.add}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setPasting(true)}>
            <Link2 className="size-4" aria-hidden />
            {t.paste}
          </Button>
        </div>
      )}
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
