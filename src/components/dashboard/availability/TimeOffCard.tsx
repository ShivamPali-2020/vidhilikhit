"use client";

import { CalendarPlus, ChevronDown, Loader2, Plane, Trash2, TriangleAlert } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { availabilityChoices } from "@/config/booking.config";
import { clockLabel, istDate, istInstant, istTime, lastDateOf, nextDate, timeOptions } from "@/lib/dashboard/hours";
import { formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking, TimeOffEntry } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { IST } from "../parts";
import { Panel, Segmented } from "../ui/controls";
import { RangeCalendar } from "./RangeCalendar";

type Labels = DashboardContent["availability"]["timeOff"];
type Mode = "days" | "part";

const OPTIONS = timeOptions(availabilityChoices);

const dateLabel = (date: string, withWeekday = true) =>
  new Intl.DateTimeFormat("en-IN", { ...(withWeekday ? { weekday: "short" } : {}), day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
const monthShort = (date: string) => new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/** Every India date an entry touches. */
const datesOf = (entry: { startsAt: string; endsAt: string; allDay: boolean }): string[] => {
  const first = istDate(entry.startsAt);
  const last = entry.allDay ? lastDateOf(entry.endsAt) : istDate(Date.parse(entry.endsAt) - 1);
  const dates: string[] = [];
  for (let date = first; date <= last && dates.length < 370; date = nextDate(date)) dates.push(date);
  return dates;
};

/** "Thu, 12 Nov" or "12 Nov – 14 Nov"; with the hours under it for part of a day. */
const describe = (entry: TimeOffEntry, labels: Labels) => {
  const first = istDate(entry.startsAt);
  if (!entry.allDay) return { title: dateLabel(first), detail: `${clockLabel(istTime(entry.startsAt))} – ${clockLabel(istTime(entry.endsAt))}` };
  const last = lastDateOf(entry.endsAt);
  return first === last
    ? { title: dateLabel(first), detail: labels.allDay }
    : { title: `${dateLabel(first, false)} – ${dateLabel(last, false)}`, detail: labels.wholeDays };
};

/** A compact native time select for part of a day. */
function TimeSelect({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block min-w-0 flex-1">
      <span className="text-sm font-medium text-fg">{label}</span>
      <span className="relative mt-1.5 block">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-full cursor-pointer appearance-none rounded-2xl border border-border bg-bg pl-4 pr-8 text-base tabular-nums text-fg transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 dark:[color-scheme:dark]"
        >
          {OPTIONS.map((option) => (
            <option key={option} value={option}>
              {clockLabel(option)}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      </span>
    </label>
  );
}

type TimeOffCardProps = {
  entries: TimeOffEntry[];
  /** Requests and confirmed sessions ahead (dots on the calendar, and what new time off would touch). */
  bookings: DashboardBooking[];
  /** Today's India date and the page's "now". */
  today: string;
  now: number;
  /** Saves new time off; resolves false when it couldn't (the page says why). */
  onAdd: (entry: Omit<TimeOffEntry, "id">) => Promise<boolean>;
  onRemove: (entry: TimeOffEntry) => void;
  labels: Labels;
};

/**
 * Time off: what's coming up (removable, with Undo), and a form to add more:
 * whole days picked on a calendar, or part of one day with its hours. Before
 * saving it lists the bookings already in that time, since time off only
 * stops new ones.
 */
export function TimeOffCard({ entries, bookings, today, now, onAdd, onRemove, labels }: TimeOffCardProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("days");
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [from, setFrom] = useState("17:00");
  const [to, setTo] = useState("20:00");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const booked = useMemo(() => new Set(bookings.map((booking) => istDate(booking.startsAt))), [bookings]);
  const away = useMemo(() => new Set(entries.flatMap(datesOf)), [entries]);

  // The stretch being added, once it's chosen and makes sense.
  const stretch =
    start && end
      ? mode === "days"
        ? { startsAt: istInstant(start), endsAt: istInstant(nextDate(end)), allDay: true }
        : { startsAt: istInstant(start, from), endsAt: istInstant(start, to), allDay: false }
      : null;
  const backwards = stretch !== null && Date.parse(stretch.endsAt) <= Date.parse(stretch.startsAt);
  const clashes =
    stretch && !backwards
      ? bookings.filter((booking) => Date.parse(booking.startsAt) < Date.parse(stretch.endsAt) && Date.parse(booking.endsAt) > Date.parse(stretch.startsAt))
      : [];

  const reset = () => {
    setOpen(false);
    setStart(null);
    setEnd(null);
    setNote("");
  };

  const submit = async () => {
    if (!stretch || backwards) return;
    setSaving(true);
    const added = await onAdd({ ...stretch, note: note.trim() });
    setSaving(false);
    if (added) reset();
  };

  return (
    <Panel
      title={labels.title}
      text={labels.text}
      actions={
        open ? null : (
          <Button variant="secondary" className="h-10 px-4" onClick={() => setOpen(true)}>
            <CalendarPlus className="size-4" aria-hidden />
            {labels.add}
          </Button>
        )
      }
    >
      <AnimatePresence initial={false}>
        {open ? (
          <m.div
            key="form"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
            className="mb-6 rounded-3xl border border-accent-ink/25 bg-accent/[0.05] p-4 sm:p-5"
          >
            <Segmented
              label={labels.title}
              value={mode}
              onChange={(value) => {
                setMode(value);
                if (value === "part" && start) setEnd(start);
              }}
              options={[
                { value: "days", label: labels.wholeDays },
                { value: "part", label: labels.partDay },
              ]}
            />
            <p className="mt-3 text-sm text-muted">{mode === "days" ? labels.pickRange : labels.pickDay}</p>
            <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
              <RangeCalendar
                mode={mode === "days" ? "range" : "single"}
                start={start}
                end={end}
                onChange={(first, last) => {
                  setStart(first);
                  setEnd(last);
                }}
                today={today}
                booked={booked}
                away={away}
                labels={labels}
              />
              <div className="space-y-4">
                {mode === "part" ? (
                  <div className="flex gap-3">
                    <TimeSelect label={labels.from} value={from} onChange={setFrom} />
                    <TimeSelect label={labels.to} value={to} onChange={setTo} />
                  </div>
                ) : null}
                <label className="block">
                  <span className="text-sm font-medium text-fg">{labels.note}</span>
                  <input
                    value={note}
                    maxLength={200}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder={labels.notePlaceholder}
                    className={fieldClass}
                  />
                </label>
                {backwards ? (
                  <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                    {labels.endBeforeStart}
                  </p>
                ) : null}
                {clashes.length > 0 ? (
                  <div role="status" className="rounded-2xl bg-rose-600/[0.07] p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-200">
                      <TriangleAlert className="size-4 shrink-0" aria-hidden />
                      {labels.conflictsTitle}
                    </p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {clashes.map((booking) => (
                        <li key={booking.id}>
                          <Link href={`/dashboard/booking/?id=${booking.id}`} className="text-fg underline-offset-4 hover:underline">
                            {formatWeekdayDateTime(booking.startsAt, "en", IST)} · {booking.contactName}
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted">{labels.conflictsText}</p>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button disabled={!stretch || backwards || saving} onClick={submit}>
                    {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {labels.save}
                  </Button>
                  <Button variant="ghost" disabled={saving} onClick={reset}>
                    {labels.cancel}
                  </Button>
                </div>
                {!stretch ? <p className="text-xs text-muted">{labels.chooseDays}</p> : null}
              </div>
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>

      {entries.length === 0 ? (
        <p className="flex items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted">
          <Plane className="size-5 shrink-0 text-accent-ink" aria-hidden />
          {labels.empty}
        </p>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {entries.map((entry) => {
              const { title, detail } = describe(entry, labels);
              const first = istDate(entry.startsAt);
              const happening = Date.parse(entry.startsAt) <= now && Date.parse(entry.endsAt) > now;
              return (
                <m.li
                  key={entry.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-2.5 pr-2"
                >
                  <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-brand-indigo py-1.5 text-center text-brand-gold">
                    <span className="text-[10px] font-semibold uppercase tracking-wider">{monthShort(first)}</span>
                    <span className="font-display text-lg font-bold leading-none">{Number(first.slice(8))}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-fg">{title}</span>
                      {happening ? <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">{labels.now}</span> : null}
                    </span>
                    <span className="block truncate text-sm text-muted">{[detail, entry.note].filter(Boolean).join(" · ")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(entry)}
                    aria-label={`${labels.remove}: ${title}`}
                    title={labels.remove}
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors",
                      "hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:text-rose-300",
                    )}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </Panel>
  );
}
