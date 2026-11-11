"use client";

import { ArrowLeft, Copy, Link2, Loader2, MessageCircle, Pencil, Video } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { ApiError, api } from "@/lib/api/client";
import { joinWords, meetingLink, meetingPlatform, PLATFORM_NAMES } from "@/lib/booking-rules/meet";
import { firstNameOf } from "@/lib/account/me";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import type { DashboardBooking } from "@/types";
import type { ActionResult } from "./BookingActions";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { IST } from "./parts";
import { Switch } from "./ui/controls";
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
const whatsappMessage = (booking: DashboardBooking, meet: string, words: DashboardContent["booking"]["meeting"]): string | null => {
  const digits = booking.contactPhone.replace(/\D/g, "");
  if (!digits) return null;
  const locale = booking.locale === "hi" || booking.locale === "mr" ? booking.locale : "en";
  const message = meetingPlatform(meet) === "meet" ? words.message : words.messageOther;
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
 * page. With a link: its platform (Google Meet, Zoom, Teams, or a link),
 * Join, Copy, Send on WhatsApp and **Change link** (any https link; the
 * calendar invitation follows, the client is emailed unless switched off,
 * and the toast offers WhatsApp with the new link). Without one (confirmed
 * before Google Calendar was connected, or making the event failed): Add
 * Google Meet, or paste any meeting link; either way the client is emailed
 * it at once.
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
  const [changing, setChanging] = useState(false);
  const [notify, setNotify] = useState(true);

  if (booking.meetUrl) {
    const meet = booking.meetUrl;
    const platform = meetingPlatform(meet);
    const whatsapp = whatsappMessage(booking, meet, t);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(meet);
        toast({ text: t.copied });
      } catch {
        toast({ text: content.booking.errors.generic, tone: "error" });
      }
    };
    const change = async () => {
      const url = meetingLink(link);
      if (!url) return setProblem(t.badLink);
      if (url === meet) return setProblem(t.same);
      setBusy(true);
      setProblem(null);
      try {
        const result = await api.changeMeet(booking.id, token, { url, notify });
        const next = whatsappMessage(booking, url, t);
        const calendarNote = result.calendar === "failed" || result.calendar === "not_connected" ? ` ${t.calendarNot}` : "";
        // WhatsApp with the new link, one tap from the toast (the page reloads with it too).
        toast({ text: `${notify ? t.changed : t.changedQuiet}${calendarNote}`, ...(next ? { action: { label: t.sendNew, run: () => window.open(next, "_blank", "noopener") } } : {}) });
        setChanging(false);
        onDone({ text: notify ? t.changed : t.changedQuiet, error: false });
      } catch (error) {
        setProblem(error instanceof ApiError && error.code === "bad_meet_link" ? t.badLink : content.booking.errors.generic);
      } finally {
        setBusy(false);
      }
    };
    return (
      <div className="rounded-2xl border border-emerald-600/25 bg-emerald-600/[0.06] p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-700 text-white">
            <Video className="size-4" aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-sm font-semibold text-fg">{platform === "other" ? t.titleOther : PLATFORM_NAMES[platform]}</p>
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
        {changing ? (
          <form
            className="mt-4 space-y-3 rounded-2xl border border-border bg-surface p-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void change();
            }}
          >
            <div>
              <p className="font-semibold text-fg">{t.changeTitle}</p>
              <p className="mt-0.5 text-sm text-muted">{t.changeText}</p>
            </div>
            <div>
              <label htmlFor={fieldId} className={labelClass}>
                {t.changeLabel}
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
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-subtle/70 px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-fg">{t.notify}</span>
                <span className="block text-xs text-muted">{t.notifyHint}</span>
              </span>
              <Switch checked={notify} onChange={setNotify} label={t.notify} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || !link.trim()}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
                {busy ? t.changing : t.changeSave}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setChanging(false);
                  setProblem(null);
                }}
              >
                <ArrowLeft className="size-4" aria-hidden />
                {t.back}
              </Button>
            </div>
            {problem ? (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {problem}
              </p>
            ) : null}
          </form>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={meet} target="_blank" rel="noopener noreferrer" className={joinClass}>
              <Video className="size-4" aria-hidden />
              {joinWords(meet, { meet: content.booking.actions.join, on: t.joinOn, link: t.joinLink })}
            </a>
            {whatsapp ? (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={pillClass}>
                <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
                {t.whatsapp}
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setLink(meet);
                setNotify(true);
                setProblem(null);
                setChanging(true);
              }}
              className={pillClass}
            >
              <Pencil className="size-4 text-accent-ink" aria-hidden />
              {t.change}
            </button>
          </div>
        )}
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
    const url = meetingLink(link);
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
