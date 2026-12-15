"use client";

import { ArrowLeft, CalendarClock, Check, HandCoins, Loader2, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { TimePicker } from "@/components/section/booking/TimePicker";
import { bookingConfig } from "@/config/booking.config";
import { ApiError, api } from "@/lib/api/client";
import { localDate } from "@/lib/booking-rules/slots";
import { bookingRefunds } from "@/lib/dashboard/booking-refunds";
import { istDateOf, rangeFromFields } from "@/lib/calendar/calendar";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AvailabilityDay, DashboardBooking, DashboardRefund } from "@/types";
import { draftOf, rangeProblem, TimeRangeFields, type RangeDraft } from "./calendar/TimeRangeFields";
import { useDashboard } from "./DashboardShell";
import { IST, Notice } from "./parts";
import { RefundByHandPanel } from "./RefundByHandPanel";
import { RefundPanel } from "./RefundPanel";
import { Segmented } from "./ui/controls";

/** What happened after an action, for the page to show (it then loads again). */
export type ActionResult = { text: string; error: boolean };

type Panel = null | "move" | "decline" | "cancel" | "refund" | "byHand";

type Times = { status: "loading" } | { status: "error" } | { status: "ready"; days: AvailabilityDay[] };

/**
 * Choosing a new time for a booking: the open times from the backend (no
 * minimum notice; confirmed sessions and busy calendar times left out), on
 * the same picker clients use, starting on the booking's own day. Or any
 * time and length, for confirming or moving (the backend refuses only a
 * clash with another confirmed session).
 */
function MoveTime({
  booking,
  mode,
  busy,
  onSubmit,
  onBack,
}: {
  booking: DashboardBooking;
  mode: "confirm" | "reschedule";
  busy: boolean;
  onSubmit: (startsAt: string, endsAt?: string) => void;
  onBack: () => void;
}) {
  const { token, content } = useDashboard();
  const a = content.booking.actions;
  const edit = content.calendarPage.edit;
  const [how, setHow] = useState<"open" | "any">("open");
  const [draft, setDraft] = useState<RangeDraft>(() => draftOf(booking.startsAt, booking.endsAt));
  const [now] = useState(() => Date.now());
  const range = rangeFromFields(draft.date, draft.start, draft.end);
  const newStart = range ? range.start !== Date.parse(booking.startsAt) : false;
  const changed = range ? newStart || range.end !== Date.parse(booking.endsAt) : false;
  const trouble = range && changed ? rangeProblem(range, now, edit) : null;
  const [times, setTimes] = useState<Times>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.ownerTimes(booking.id, token).then(
      ({ days }) => {
        if (!active) return;
        const own = localDate(Date.parse(booking.startsAt), bookingConfig);
        setTimes({ status: "ready", days });
        setDate(days.find((day) => day.date === own && day.slots.length > 0)?.date ?? days.find((day) => day.slots.length > 0)?.date ?? null);
      },
      () => active && setTimes({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [booking.id, booking.startsAt, token, attempt]);

  return (
    <div className="rounded-2xl border border-border bg-subtle p-4">
      <p className="flex items-start gap-2 text-sm text-fg">
        <CalendarClock className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
        {a.agreeFirst}
      </p>
      <div className="mt-4">
        <Segmented
          label={mode === "confirm" ? a.confirmAt : a.reschedule}
          value={how}
          options={[
            { value: "open", label: a.openTimes },
            { value: "any", label: a.anyTime },
          ]}
          onChange={setHow}
        />
      </div>
      <div className="mt-4">
        {how === "any" ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">{a.anyTimeText}</p>
            <TimeRangeFields value={draft} onChange={setDraft} labels={edit} lengths={[30, 45, 60, 90]} minDate={istDateOf(now)} />
            {trouble ? (
              <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">
                {trouble}
              </p>
            ) : null}
          </div>
        ) : times.status === "loading" ? (
          <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted">
            <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
            {content.time.loading}
          </p>
        ) : times.status === "error" ? (
          <div className="py-4">
            <p role="alert" className="text-sm text-fg">
              {content.time.error}
            </p>
            <Button
              variant="secondary"
              className="mt-3"
              onClick={() => {
                setTimes({ status: "loading" });
                setAttempt((count) => count + 1);
              }}
            >
              {content.time.retry}
            </Button>
          </div>
        ) : times.days.every((day) => day.slots.length === 0) ? (
          <p className="py-4 text-sm text-muted">{content.time.noneAtAll}</p>
        ) : (
          <TimePicker
            days={times.days}
            date={date}
            onDate={(next) => {
              setDate(next);
              setSlot(null);
            }}
            slot={slot}
            onSlot={setSlot}
            labels={content.time}
            locale="en"
            visitorZone={null}
          />
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {how === "any" ? (
          <Button
            disabled={!range || !changed || Boolean(trouble) || busy}
            onClick={() => range && onSubmit(new Date(range.start).toISOString(), new Date(range.end).toISOString())}
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
            {busy
              ? a.working
              : range && (newStart || mode === "confirm")
                ? fillTemplate(mode === "confirm" ? a.confirmAtButton : a.rescheduleButton, { time: formatWeekdayDateTime(new Date(range.start), "en", IST) })
                : a.resizeButton}
          </Button>
        ) : (
          <Button disabled={!slot || busy} onClick={() => slot && onSubmit(slot)}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
            {busy
              ? a.working
              : slot
                ? fillTemplate(mode === "confirm" ? a.confirmAtButton : a.rescheduleButton, { time: formatWeekdayDateTime(slot, "en", IST) })
                : a.chooseTime}
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden />
          {a.back}
        </Button>
      </div>
    </div>
  );
}

const NO_REFUNDS: DashboardRefund[] = [];

const dangerButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-rose-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60";

/**
 * What the owner and the team can do with a booking:
 * - a request: Confirm (unless its time is already confirmed for someone
 *   else), Confirm at another time, or Decline with a note;
 * - a confirmed session still to come: Move to another time; owners also
 *   Cancel session (asking how much goes back, `RefundPanel`; paid directly
 *   or free: just a note);
 * - owners: Refund, on any booking whose online payment was charged and
 *   isn't all refunded (a finished session too); and Mark as refunded, for
 *   money sent back by hand on such a booking or one paid directly
 *   (`RefundByHandPanel`; a refund still to send by hand has its own card).
 * Its meeting link is on `MeetingCard`. Every action runs on the backend,
 * which checks it again; the page then loads the booking afresh.
 */
export function BookingActions({
  booking,
  takenBy,
  refunds = NO_REFUNDS,
  onDone,
  now,
}: {
  booking: DashboardBooking;
  /** The confirmed session already in this request's time, if any. */
  takenBy: DashboardBooking | null;
  /** Its refunds so far (owners only; none for team members, or on a request). */
  refunds?: DashboardRefund[];
  onDone: (result: ActionResult) => void;
  /** When the page loaded (a started session can't be moved or cancelled). */
  now: number;
}) {
  const { token, content, isOwner } = useDashboard();
  const a = content.booking.actions;
  const done = content.booking.done;
  const errors = content.booking.errors;
  const noteId = useId();
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const isRequest = booking.status === "awaiting_approval";
  const isUpcoming = booking.status === "confirmed" && Date.parse(booking.startsAt) > now;
  // Paid to Siddhesh directly, or free: cancelling refunds nothing on the site.
  const offline = booking.paidBy !== "online";
  // Owners: what was paid and what can still go back (refunds on their way count as gone; what's owed is part of it).
  const money = isOwner ? bookingRefunds(booking, refunds) : null;
  // A charged online payment: refunded at the gateway.
  const paidPaise = money && !offline && booking.payment?.status === "captured" ? money.paidPaise : null;
  const leftPaise = money?.sums.canRefundPaise ?? 0;
  const canRefund = paidPaise !== null && leftPaise >= 100;
  // Sent back by hand (a refund still to send by hand has its own card at the top).
  const canByHand = money !== null && !isRequest && !money.owed && leftPaise >= 100;
  if (!isRequest && !isUpcoming && !canRefund && !canByHand) return null;

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setProblem(null);
    try {
      const text = await work();
      setPanel(null);
      setNote("");
      onDone({ text, error: false });
    } catch (error) {
      setProblem(
        error instanceof ApiError
          ? error.code === "time_taken"
            ? errors.time_taken
            : error.code === "time_unavailable"
              ? errors.time_unavailable
              : error.code === "capture_failed" || error.code === "bad_length" || error.code === "in_past" || error.code === "started"
                ? error.message
                : errors.generic
          : errors.generic,
      );
    } finally {
      setBusy(false);
    }
  };

  const confirm = (startsAt?: string, endsAt?: string) =>
    run(async () => {
      const result = await api.confirmBooking(booking.id, token, startsAt, endsAt);
      return result.calendar === "added" ? done.confirmed : result.calendar === "failed" ? done.confirmedCalendarFailed : done.confirmedNoMeet;
    });
  const reschedule = (startsAt: string, endsAt?: string) =>
    run(async () => {
      const failed = (await api.rescheduleBooking(booking.id, startsAt, token, endsAt)).calendar === "failed";
      // A new length alone isn't emailed: the calendar invitation updates.
      if (Date.parse(startsAt) === Date.parse(booking.startsAt)) return failed ? done.resizedCalendarFailed : done.resized;
      return failed ? done.movedCalendarFailed : done.moved;
    });
  const decline = () =>
    run(async () => {
      await api.declineBooking(booking.id, isRequest || offline ? note.trim() : "", token);
      return isRequest ? done.declined : offline ? done.cancelled : done.refunded;
    });

  const open = (next: Panel) => {
    setPanel(next);
    setProblem(null);
  };

  return (
    <div className="space-y-3">
      {panel === null ? (
        <div className="flex flex-wrap gap-2">
          {isRequest ? (
            <>
              {takenBy ? null : (
                <Button disabled={busy} onClick={() => confirm()}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                  {busy ? a.working : a.confirm}
                </Button>
              )}
              <Button variant={takenBy ? "primary" : "secondary"} disabled={busy} onClick={() => open("move")}>
                <CalendarClock className="size-4" aria-hidden />
                {a.confirmAt}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => open("decline")}>
                <X className="size-4" aria-hidden />
                {a.decline}
              </Button>
            </>
          ) : (
            <>
              {isUpcoming ? (
                <Button variant="secondary" disabled={busy} onClick={() => open("move")}>
                  <CalendarClock className="size-4" aria-hidden />
                  {a.reschedule}
                </Button>
              ) : null}
              {isUpcoming && isOwner ? (
                <Button variant="ghost" disabled={busy} className="text-rose-700 hover:bg-rose-600/10 dark:text-rose-300" onClick={() => open("cancel")}>
                  {offline || paidPaise !== null ? a.cancelSession : a.cancelRefund}
                </Button>
              ) : null}
              {canRefund ? (
                <Button variant="ghost" disabled={busy} onClick={() => open("refund")}>
                  <RotateCcw className="size-4" aria-hidden />
                  {content.booking.refund.button}
                </Button>
              ) : null}
              {canByHand ? (
                <Button variant="ghost" disabled={busy} onClick={() => open("byHand")}>
                  <HandCoins className="size-4" aria-hidden />
                  {content.refunds.button}
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {panel === "move" ? (
        <MoveTime
          booking={booking}
          mode={isRequest ? "confirm" : "reschedule"}
          busy={busy}
          onSubmit={(startsAt, endsAt) => (isRequest ? confirm(startsAt, endsAt) : reschedule(startsAt, endsAt))}
          onBack={() => open(null)}
        />
      ) : null}

      {(panel === "cancel" && paidPaise !== null) || panel === "refund" ? (
        <RefundPanel
          booking={booking}
          paidPaise={paidPaise ?? 0}
          leftPaise={leftPaise}
          mode={panel === "cancel" ? "cancel" : "refund"}
          onDone={(result) => {
            setPanel(null);
            onDone(result);
          }}
          onBack={() => open(null)}
        />
      ) : null}

      {panel === "byHand" && money ? (
        <RefundByHandPanel
          target={{ kind: "booking", id: booking.id }}
          paidPaise={money.paidPaise}
          sums={money.sums}
          defaultVia={offline ? (booking.directPayment?.method ?? "upi") : "gateway"}
          onDone={(result) => {
            setPanel(null);
            onDone(result);
          }}
          onBack={() => open(null)}
        />
      ) : null}

      {panel === "decline" || (panel === "cancel" && paidPaise === null) ? (
        <div className="rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4">
          {panel === "decline" || offline ? (
            <>
              {panel === "cancel" ? <p className="mb-3 text-sm text-fg">{a.cancelSessionText}</p> : null}
              <label htmlFor={noteId} className={labelClass}>
                {a.declineNote}
              </label>
              <textarea
                id={noteId}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={a.declineNotePlaceholder}
                maxLength={400}
                rows={2}
                className={cn(fieldClass, "mt-1.5 min-h-20 resize-y")}
              />
            </>
          ) : (
            <p className="text-sm text-fg">{a.cancelRefundText}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={decline} className={dangerButton}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {busy ? a.working : panel === "decline" ? a.declineConfirm : offline ? a.cancelSessionConfirm : a.cancelRefundConfirm}
            </button>
            <Button variant="ghost" disabled={busy} onClick={() => open(null)}>
              <ArrowLeft className="size-4" aria-hidden />
              {a.back}
            </Button>
          </div>
        </div>
      ) : null}

      {problem ? <Notice text={problem} error /> : null}
    </div>
  );
}
