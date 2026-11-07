"use client";

import { AlertTriangle, CalendarClock, CalendarPlus, CalendarX2, Check, ChevronRight, Clock3, ExternalLink, Layers, Loader2, MoveRight, Pencil, Phone, Plane, UsersRound, Video } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { ApiError, api } from "@/lib/api/client";
import { addDays } from "@/lib/booking-rules/slots";
import { instantAt, istDateOf, rangeFromFields, type DayItem } from "@/lib/calendar/calendar";
import { addTimeOff } from "@/lib/dashboard/availability-data";
import { fillTemplate, formatInr, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { CalendarBooking, GoogleBlock } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Ask } from "../ui/Ask";
import { ChoiceChips } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { CalendarSheet, rangeLabel, timeLabel, toneOf, type CalendarLabels } from "./parts";
import { draftOf, rangeProblem, TimeRangeFields, type RangeDraft } from "./TimeRangeFields";

/** "Tue, 3 Nov, 10:00 am". */
const when = (instant: string | number) => formatWeekdayDateTime(new Date(instant), "en", IST);

/** A backend error as the person should read it. */
const problem = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

const bookingHref = (id: string) => `/dashboard/booking/?id=${id}`;

/** One line of facts in a sheet. */
function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-2.5 text-sm text-fg first:pt-0 last:pb-0">
      <span className="mt-0.5 text-muted">{icon}</span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</span>
    </li>
  );
}

/**
 * A booking tapped on the calendar: when, what, who, how it was paid, and
 * what can be done now: confirm or decline a request, join a session's Meet,
 * or open the booking for everything else.
 */
export function BookingSheet({
  booking,
  labels,
  serviceNames,
  now,
  onClose,
  onChanged,
  onChangeTime,
}: {
  booking: CalendarBooking;
  labels: CalendarLabels;
  serviceNames: Record<string, string>;
  now: number;
  onClose: () => void;
  onChanged: () => void;
  /** A session still to come or running: open the time and length to change. */
  onChangeTime: () => void;
}) {
  const { token } = useDashboard();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const s = labels.sheet;
  const tone = toneOf(booking, now);
  const upcoming = Date.parse(booking.endsAt) > now;
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast({ text: done });
      onChanged();
      onClose();
    } catch (error) {
      toast({ text: problem(error, labels.failed), tone: "error" });
      setBusy(false);
    }
  };

  const paid =
    booking.amountPaise === null
      ? null
      : booking.paidBy === "free"
        ? s.free
        : booking.paidBy === "outside"
          ? `${s.outside} · ${formatInr(booking.amountPaise / 100, "en")}`
          : fillTemplate(s.paid, { amount: formatInr(booking.amountPaise / 100, "en") });

  return (
    <CalendarSheet
      title={booking.name}
      icon={booking.consultations ? Layers : CalendarClock}
      iconClass={tone === "request" ? "bg-accent text-on-accent" : undefined}
      closeLabel={s.close}
      onClose={onClose}
      subtitle={
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", tone === "request" ? "bg-accent/20 text-accent-ink" : tone === "session" ? "bg-primary/10 text-primary" : "bg-subtle text-muted")}>
          {s.status[booking.status]}
          {booking.status === "awaiting_approval" && booking.confirmBy ? ` · ${fillTemplate(labels.item.confirmBy, { time: when(booking.confirmBy) })}` : ""}
        </span>
      }
    >
      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface p-4">
        <Fact icon={<CalendarClock className="size-4" aria-hidden />}>
          <span className="font-semibold">{when(booking.startsAt)}</span>
          <span className="block text-muted">{rangeLabel(booking.startsAt, booking.endsAt)}</span>
        </Fact>
        <Fact icon={<Layers className="size-4" aria-hidden />}>
          {serviceNames[booking.serviceSlug] ?? booking.serviceSlug}
          {booking.consultations ? <span className="text-muted"> · {fillTemplate(labels.item.consultations, { count: booking.consultations })}</span> : null}
          <span className="block text-xs text-muted">
            {booking.reference}
            {paid ? ` · ${paid}` : ""}
          </span>
        </Fact>
        {booking.phone ? (
          <Fact icon={<Phone className="size-4" aria-hidden />}>
            <a href={`tel:${booking.phone}`} className="font-medium text-accent-ink underline-offset-2 hover:underline">
              {booking.phone}
            </a>
          </Fact>
        ) : null}
        {booking.flag ? (
          <Fact icon={<AlertTriangle className="size-4 text-amber-500" aria-hidden />}>
            {booking.flag.kind === "moved" ? `${labels.item.flagMoved}: ${when(booking.flag.startsAt)}` : labels.item.flagRemoved}
          </Fact>
        ) : null}
      </ul>

      {asking ? (
        <div className="mt-4">
          <Ask
            danger
            text={fillTemplate(s.declineAsk, { name: booking.name })}
            yes={s.decline}
            no={labels.move.cancel}
            onNo={() => setAsking(false)}
            onYes={() => run(() => api.declineBooking(booking.id, "", token), s.declined)}
          />
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2">
        {booking.status === "awaiting_approval" && upcoming ? (
          <>
            <Button disabled={busy} onClick={() => run(() => api.confirmBooking(booking.id, token), s.confirmed)}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              {s.confirm}
            </Button>
            <Link href={bookingHref(booking.id)} className="inline-flex h-11 items-center gap-1 rounded-full border border-border bg-surface px-4 text-sm font-medium text-fg hover:border-accent-ink/50">
              {s.another}
            </Link>
            <Button variant="ghost" disabled={busy} onClick={() => setAsking(true)}>
              {s.decline}
            </Button>
          </>
        ) : null}
        {tone === "session" && upcoming ? (
          <Button variant="secondary" onClick={onChangeTime}>
            <Clock3 className="size-4" aria-hidden />
            {s.change}
          </Button>
        ) : null}
        {booking.status === "confirmed" && upcoming && booking.meetUrl ? (
          <a href={booking.meetUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700">
            <Video className="size-4" aria-hidden />
            {s.join}
          </a>
        ) : null}
        <Link href={bookingHref(booking.id)} className="inline-flex h-11 items-center gap-1 rounded-full px-4 text-sm font-semibold text-accent-ink hover:bg-accent/10">
          {s.open}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      {tone === "session" && upcoming ? <p className="mt-3 text-xs text-muted">{touch ? s.dragTouch : s.drag}</p> : null}
    </CalendarSheet>
  );
}

/**
 * "Who gets 10:00?": requests for the same time side by side, soonest
 * deadline first. Confirm one (the rest stay, marked as taken, to confirm at
 * another time or decline), or decline them all with one tap once the time
 * is taken.
 */
export function StackSheet({
  stack,
  labels,
  serviceNames,
  onClose,
  onChanged,
}: {
  stack: Extract<DayItem, { kind: "stack" }>;
  labels: CalendarLabels;
  serviceNames: Record<string, string>;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { token } = useDashboard();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const st = labels.stack;
  const taken = stack.takenBy;

  const confirm = async (request: CalendarBooking) => {
    setBusy(request.id);
    try {
      await api.confirmBooking(request.id, token);
      toast({ text: fillTemplate(st.confirmed, { name: request.name }) });
      onChanged();
      onClose();
    } catch (error) {
      toast({ text: problem(error, labels.failed), tone: "error" });
      setBusy(null);
    }
  };

  const declineAll = async () => {
    setBusy("all");
    try {
      for (const request of stack.requests) await api.declineBooking(request.id, "", token);
      toast({ text: st.declined });
      onChanged();
      onClose();
    } catch (error) {
      toast({ text: problem(error, labels.failed), tone: "error" });
      onChanged();
      setBusy(null);
    }
  };

  return (
    <CalendarSheet
      title={fillTemplate(st.title, { time: timeLabel(stack.start) })}
      icon={UsersRound}
      iconClass="bg-accent text-on-accent"
      closeLabel={labels.sheet.close}
      onClose={onClose}
      subtitle={taken ? fillTemplate(st.takenText, { name: taken.name }) : fillTemplate(st.text, { count: stack.requests.length })}
    >
      <ul className="space-y-2">
        {stack.requests.map((request, index) => (
          <li key={request.id} className="rounded-2xl border border-border bg-surface p-3.5 motion-safe:animate-rise" style={{ animationDelay: `${index * 60}ms` }}>
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/20 font-display text-base font-semibold text-accent-ink">{request.name.slice(0, 1)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-fg">{request.name}</p>
                <p className="truncate text-xs text-muted">
                  {serviceNames[request.serviceSlug] ?? request.serviceSlug} · {rangeLabel(request.startsAt, request.endsAt)}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {request.confirmBy ? fillTemplate(labels.item.confirmBy, { time: when(request.confirmBy) }) : null}
                  {request.amountPaise !== null ? ` · ${fillTemplate(labels.sheet.paid, { amount: formatInr(request.amountPaise / 100, "en") })}` : ""}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {!taken ? (
                <Button className="h-9 px-4" disabled={busy !== null} onClick={() => confirm(request)}>
                  {busy === request.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                  {fillTemplate(st.confirm, { name: request.name.split(" ")[0] ?? request.name })}
                </Button>
              ) : null}
              <Link href={bookingHref(request.id)} className="inline-flex h-9 items-center gap-1 rounded-full border border-border px-3.5 text-sm font-medium text-fg hover:border-accent-ink/50">
                {taken ? labels.sheet.another : labels.sheet.open}
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {taken ? (
        <div className="mt-4">
          {asking ? (
            <Ask danger text={fillTemplate(st.declineAsk, { count: stack.requests.length })} yes={st.declineAll} no={labels.move.cancel} onNo={() => setAsking(false)} onYes={declineAll} />
          ) : (
            <Button variant="ghost" disabled={busy !== null} onClick={() => setAsking(true)}>
              {busy === "all" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {st.declineAll}
            </Button>
          )}
        </div>
      ) : null}
    </CalendarSheet>
  );
}

type SlotChoice = "menu" | "off" | "busy";
type Duration = "30" | "60" | "120" | "rest" | "day" | "custom";

/**
 * An empty time tapped: how it stands (inside the hours, free, busy in
 * Google), then New booking (that time filled in), Time off, or a busy event
 * saved to Google Calendar: for a quick length, or Custom (any date, start
 * and end, up to a day).
 */
export function SlotSheet({
  date,
  minutes,
  labels,
  inside,
  clash,
  googleBusy,
  googleConnected,
  onClose,
  onChanged,
}: {
  date: string;
  minutes: number;
  labels: CalendarLabels;
  inside: boolean;
  clash: CalendarBooking | null;
  googleBusy: boolean;
  googleConnected: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { token, isOwner } = useDashboard();
  const toast = useToast();
  const sl = labels.slot;
  const [choice, setChoice] = useState<SlotChoice>("menu");
  const [duration, setDuration] = useState<Duration>("60");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const start = instantAt(date, minutes);
  const startsAt = new Date(start).toISOString();
  const dayEnd = instantAt(addDays(date, 1), 0);
  const quickEnd = duration === "rest" || duration === "day" || duration === "custom" ? dayEnd : Math.min(dayEnd, start + Number(duration) * 60_000);
  const [now] = useState(() => Date.now());
  const [draft, setDraft] = useState<RangeDraft>(() => draftOf(start, start + 60 * 60_000));
  const custom = duration === "custom" ? rangeFromFields(draft.date, draft.start, draft.end) : null;
  const from = custom ? custom.start : duration === "day" ? instantAt(date, 0) : start;
  const end = custom ? custom.end : quickEnd;
  const trouble = custom ? rangeProblem(custom, now, labels.edit, { keepStart: true, maxMinutes: 24 * 60 }) : null;
  const pick = (next: Duration) => {
    // Custom starts from what was picked, to adjust from there.
    if (next === "custom" && duration !== "custom") setDraft(draftOf(from, end));
    setDuration(next);
  };

  const save = async () => {
    setSaving(true);
    try {
      if (choice === "off") {
        const allDay = duration === "day";
        await addTimeOff({ startsAt: new Date(from).toISOString(), endsAt: new Date(end).toISOString(), allDay, note: title.trim() });
        toast({ text: sl.timeOffAdded });
      } else {
        await api.addBusyEvent({ title: title.trim(), startsAt: new Date(from).toISOString(), endsAt: new Date(end).toISOString() }, token);
        toast({ text: sl.busyAdded });
      }
      onChanged();
      onClose();
    } catch (error) {
      toast({ text: problem(error, labels.failed), tone: "error" });
      setSaving(false);
    }
  };

  const option = (key: SlotChoice | "new", icon: ReactNode, name: string, text: string, disabled = false) => {
    const body = (
      <>
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-subtle text-accent-ink">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">{name}</span>
          <span className="block text-xs text-muted">{text}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </>
    );
    const className = "flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left transition-colors hover:border-accent-ink/50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
    return key === "new" ? (
      <Link href={`/dashboard/booking/new/?startsAt=${encodeURIComponent(startsAt)}`} className={className}>
        {body}
      </Link>
    ) : (
      <button type="button" disabled={disabled} onClick={() => setChoice(key)} className={className}>
        {body}
      </button>
    );
  };

  return (
    <CalendarSheet
      title={fillTemplate(sl.title, { date: formatWeekdayDateTime(new Date(start), "en", IST).split(",").slice(0, 2).join(","), time: timeLabel(start) })}
      icon={CalendarPlus}
      closeLabel={labels.sheet.close}
      onClose={onClose}
      subtitle={
        <span className="flex flex-wrap gap-1.5">
          <Chip ok={inside}>{inside ? sl.inside : sl.outside}</Chip>
          <Chip ok={!clash}>{clash ? fillTemplate(sl.clash, { name: clash.name }) : sl.free}</Chip>
          {googleBusy ? <Chip ok={false}>{sl.googleBusy}</Chip> : null}
        </span>
      }
    >
      {choice === "menu" ? (
        <div className="space-y-2">
          {option("new", <CalendarPlus className="size-5" aria-hidden />, sl.newBooking, sl.newBookingText)}
          {option("off", <Plane className="size-5" aria-hidden />, sl.timeOff, sl.timeOffText)}
          {isOwner ? option("busy", <CalendarX2 className="size-5" aria-hidden />, sl.busyEvent, googleConnected ? sl.busyEventText : sl.busyNeedsGoogle, !googleConnected) : null}
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div>
            <p className={labelClass}>{sl.for}</p>
            <ChoiceChips
              className="mt-2"
              label={sl.for}
              value={duration}
              onChange={pick}
              choices={(["30", "60", "120", "rest", "day", "custom"] as const).map((value) => ({ value, label: sl.durations[value] }))}
            />
          </div>
          {duration === "custom" ? (
            <div className="space-y-2">
              <TimeRangeFields value={draft} onChange={setDraft} labels={labels.edit} />
              {trouble ? (
                <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">
                  {trouble}
                </p>
              ) : null}
            </div>
          ) : null}
          <div>
            <label htmlFor="slot-title" className={labelClass}>
              {choice === "busy" ? sl.what : sl.note}
            </label>
            <input id="slot-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={choice === "busy" ? 120 : 200} placeholder={choice === "busy" ? sl.whatPlaceholder : ""} className={cn(fieldClass, "mt-1.5")} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={saving || (choice === "busy" && !title.trim()) || (duration === "custom" && (!custom || Boolean(trouble)))}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              {sl.save}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setChoice("menu")}>
              {sl.back}
            </Button>
            {duration === "custom" ? null : <span className="text-xs text-muted">{rangeLabel(from, end)}</span>}
          </div>
        </form>
      )}
    </CalendarSheet>
  );
}

function Chip({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", ok ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-200" : "bg-amber-500/15 text-amber-800 dark:text-amber-200")}>
      {children}
    </span>
  );
}

/**
 * A Google event tapped: its time, Open in Google Calendar, and for busy
 * events made here, Change (title, date, start and end) and Remove.
 */
export function BlockSheet({ block, labels, now, onClose, onChanged }: { block: GoogleBlock; labels: CalendarLabels; now: number; onClose: () => void; onChanged: () => void }) {
  const { token, isOwner } = useDashboard();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(block.title ?? "");
  const [draft, setDraft] = useState<RangeDraft>(() => draftOf(block.start, block.end));
  const e = labels.edit;
  const range = rangeFromFields(draft.date, draft.start, draft.end);
  const trouble = range ? rangeProblem(range, now, e, { keepStart: Date.parse(block.start) <= now && range.start === Date.parse(block.start), maxMinutes: 24 * 60 }) : null;

  const act = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast({ text: done });
      onChanged();
      onClose();
    } catch (error) {
      toast({ text: problem(error, labels.failed), tone: "error" });
      setBusy(false);
    }
  };
  const remove = () => act(() => api.removeBusyEvent(block.id, token), labels.sheet.removed);
  const save = () =>
    range && act(() => api.updateBusyEvent(block.id, { title: title.trim(), startsAt: new Date(range.start).toISOString(), endsAt: new Date(range.end).toISOString() }, token), e.saved);

  const name = block.title ?? (block.kind === "available" ? labels.available : labels.busy);
  const own = block.kind === "own" && isOwner;
  return (
    <CalendarSheet
      title={editing ? e.title : name}
      icon={editing ? Pencil : block.kind === "available" ? CalendarPlus : CalendarX2}
      iconClass={block.kind === "available" ? "bg-emerald-600 text-white" : undefined}
      closeLabel={labels.sheet.close}
      onClose={onClose}
      subtitle={block.allDay ? `${when(block.start).split(",").slice(0, 2).join(",")} · ${labels.allDay}` : `${when(block.start)} – ${timeLabel(block.end)}`}
    >
      {editing ? (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div>
            <label htmlFor="block-title" className={labelClass}>
              {labels.slot.what}
            </label>
            <input id="block-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className={cn(fieldClass, "mt-1.5")} />
          </div>
          <TimeRangeFields value={draft} onChange={setDraft} labels={e} minDate={istDateOf(now)} />
          {trouble ? (
            <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">
              {trouble}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !range || Boolean(trouble) || !title.trim()}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              {labels.slot.save}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
              {labels.slot.back}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {own && !block.allDay ? (
            <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
              <Clock3 className="size-4" aria-hidden />
              {labels.sheet.change}
            </Button>
          ) : null}
          {block.link ? (
            <a href={block.link} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium text-fg hover:border-accent-ink/50">
              <ExternalLink className="size-4" aria-hidden />
              {labels.sheet.openGoogle}
            </a>
          ) : null}
          {own ? (
            <Button variant="ghost" disabled={busy} onClick={remove}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {labels.sheet.remove}
            </Button>
          ) : null}
        </div>
      )}
    </CalendarSheet>
  );
}

/** How a new time stands, for the move sheet's chips. */
export type RangeFacts = { inside: boolean; clash: CalendarBooking | null; googleBusy: boolean };

/**
 * A session's time and length to change: dropped on the grid (its new time
 * filled in), or Change time. Any time that doesn't clash with another
 * confirmed session; chips say whether it's inside the hours or busy in
 * Google. A new start emails the client; a new length alone updates the
 * calendar invitation. A running session keeps its start.
 */
export function MoveSheet({
  booking,
  startsAt,
  endsAt,
  labels,
  now,
  factsFor,
  onClose,
  onChanged,
}: {
  booking: CalendarBooking;
  startsAt: string;
  endsAt: string;
  labels: CalendarLabels;
  now: number;
  factsFor: (booking: CalendarBooking, start: number, end: number) => RangeFacts;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { token } = useDashboard();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<RangeDraft>(() => draftOf(startsAt, endsAt));
  const mv = labels.move;
  const sl = labels.slot;
  const running = Date.parse(booking.startsAt) <= now;
  const range = rangeFromFields(draft.date, draft.start, draft.end);
  const newStart = range ? range.start !== Date.parse(booking.startsAt) : false;
  const changed = range ? newStart || range.end !== Date.parse(booking.endsAt) : false;
  const facts = range ? factsFor(booking, range.start, range.end) : null;
  const trouble = range ? rangeProblem(range, now, labels.edit, { keepStart: running }) : null;

  const save = async () => {
    if (!range) return;
    setBusy(true);
    try {
      const { calendar } = await api.rescheduleBooking(booking.id, new Date(range.start).toISOString(), token, new Date(range.end).toISOString());
      toast({ text: calendar === "failed" ? mv.calendarFailed : newStart ? mv.moved : mv.resized, tone: calendar === "failed" ? "error" : undefined });
      onChanged();
      onClose();
    } catch (error) {
      toast({ text: problem(error, labels.failed), tone: "error" });
      setBusy(false);
    }
  };

  return (
    <CalendarSheet
      title={fillTemplate(mv.title, { name: booking.name })}
      icon={MoveRight}
      closeLabel={labels.sheet.close}
      onClose={onClose}
      subtitle={running ? mv.runningText : newStart || !changed ? mv.text : mv.lengthText}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TimeRangeFields value={draft} onChange={setDraft} labels={labels.edit} keepStart={running} lengths={[30, 45, 60, 90]} minDate={istDateOf(now)} />
        {range && changed ? (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-sm">
            <span className="min-w-0 flex-1 text-muted line-through">
              {when(booking.startsAt)} – {timeLabel(booking.endsAt)}
            </span>
            <MoveRight className="size-4 shrink-0 text-accent-ink" aria-hidden />
            <span className="min-w-0 flex-1 text-right font-semibold text-fg">
              {when(range.start)} – {timeLabel(range.end)}
            </span>
          </div>
        ) : null}
        {facts && changed ? (
          <span className="flex flex-wrap gap-1.5">
            <Chip ok={facts.inside}>{facts.inside ? sl.inside : sl.outside}</Chip>
            <Chip ok={!facts.clash}>{facts.clash ? fillTemplate(mv.clash, { name: facts.clash.name }) : sl.free}</Chip>
            {facts.googleBusy ? <Chip ok={false}>{sl.googleBusy}</Chip> : null}
          </span>
        ) : null}
        {trouble && changed ? (
          <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">
            {trouble}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !range || !changed || Boolean(trouble) || Boolean(facts?.clash)}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
            {newStart || !changed ? mv.confirm : mv.saveLength}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            {mv.cancel}
          </Button>
        </div>
      </form>
    </CalendarSheet>
  );
}
