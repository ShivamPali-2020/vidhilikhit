"use client";

import { AlertTriangle, CircleDot, Layers, Moon, Sparkle } from "lucide-react";
import { m } from "motion/react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { sessionLength } from "@/config/booking.config";
import { clipToDay, instantAt, layoutLanes, minuteOfDay, snapMinutes, type DayItem } from "@/lib/calendar/calendar";
import type { AstroDay } from "@/lib/calendar/astro-days";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { CalendarBooking, GoogleBlock, TimeOffEntry } from "@/types";
import { TONE_CLASS, rangeLabel, shortTime, timeLabel, toneOf, type CalendarLabels } from "./parts";

/** Everything drawn in one day's column. */
export type DayLayer = {
  date: string;
  items: DayItem[];
  /** Google's timed events (busy, available, the dashboard's own). */
  blocks: GoogleBlock[];
  /** All-day things: Google's all-day events and whole days off. */
  allDay: { id: string; label: string; kind: "busy" | "available" | "own" | "off"; block?: GoogleBlock }[];
  /** Time off for part of the day. */
  timeOff: TimeOffEntry[];
  /** Minutes outside the weekly hours (shaded). */
  closed: { from: number; to: number }[];
  astro: AstroDay | null;
};

type TimeGridProps = {
  days: DayLayer[];
  labels: CalendarLabels;
  serviceNames: Record<string, string>;
  now: number;
  today: string;
  showRahu: boolean;
  showPanchang: boolean;
  /** Where the hours start when the view opens. */
  firstHour: number;
  /** Whether sessions can be dragged to another time, or stretched. */
  canMove: boolean;
  onSlot: (date: string, minutes: number) => void;
  onBooking: (booking: CalendarBooking) => void;
  onStack: (item: Extract<DayItem, { kind: "stack" }>) => void;
  onBlock: (block: GoogleBlock) => void;
  onPickDay: (date: string) => void;
  onSwipe: (direction: 1 | -1) => void;
  /** The confirmed session a new time would clash with (the drag turns red). */
  clashOf: (booking: CalendarBooking, start: number, end: number) => CalendarBooking | null;
  /** A session dropped at a new time or length: the sheet to check and save it. */
  onDrop: (booking: CalendarBooking, startsAt: string, endsAt: string) => void;
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const COLUMNS: Record<number, string> = { 1: "grid-cols-1", 3: "grid-cols-3", 7: "grid-cols-7" };
const LONG_PRESS_MS = 380;
const STEP = sessionLength.dragStepMinutes;

type Drag = {
  booking: CalendarBooking;
  /** Moving the whole session, or stretching its end. */
  mode: "move" | "resize";
  /** Where the dragged edge (the start, or the end) sits under the pointer, in minutes from the grab. */
  grab: number;
  date: string;
  /** The new start (moving) or end (stretching), in minutes of `date`. */
  minutes: number;
};

/** The new start and end a drag stands for. */
const dragRange = (drag: Drag): { start: number; end: number } => {
  const start = Date.parse(drag.booking.startsAt);
  const end = Date.parse(drag.booking.endsAt);
  if (drag.mode === "resize") return { start, end: instantAt(drag.date, drag.minutes) };
  const moved = instantAt(drag.date, drag.minutes);
  return { start: moved, end: moved + (end - start) };
};

/**
 * The day, three-day and week views: a column per day on a 24-hour grid,
 * scrolled to the working hours. Behind the bookings: hours outside the
 * weekly hours shaded, time off striped, Google's busy times hatched, its
 * "Available" times in green, Rahu Kaal in a soft red band. Overlapping
 * items sit side by side; requests for the same time are one stacked card.
 * A tap on empty time offers New booking, Time off or a busy event; a
 * session can be dragged (press and hold on a phone) to another time, or
 * its bottom edge dragged to change its length (every 15 minutes); the
 * sheet that follows checks it and saves.
 * Phones: swipe sideways for the next days, pinch to zoom the hours.
 */
export function TimeGrid(props: TimeGridProps) {
  const { days, labels, now, today, showRahu, showPanchang, firstHour } = props;
  const [hourHeight, setHourHeight] = useState(64);
  const scrollRef = useRef<HTMLDivElement>(null);
  const columnRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  // For the gesture handlers, which outlive a render.
  const dragRef = useRef<Drag | null>(null);
  const hourHeightRef = useRef(hourHeight);
  const suppressClickRef = useRef(false);
  useLayoutEffect(() => {
    dragRef.current = drag;
    hourHeightRef.current = hourHeight;
  });

  // Opens at the working hours (once per set of days).
  const firstDate = days[0]?.date;
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (scroller) scroller.scrollTop = Math.max(0, (firstHour - 0.5) * hourHeightRef.current);
  }, [firstDate, firstHour]);

  // Phones: a sideways swipe moves the days; two fingers zoom the hours.
  const swipe = useEffectEvent((direction: 1 | -1) => props.onSwipe(direction));
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let start: { x: number; y: number } | null = null;
    let pinch: { distance: number; height: number } | null = null;
    const distanceOf = (touches: TouchList) => Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);
    const onStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        pinch = { distance: distanceOf(event.touches), height: hourHeightRef.current };
        start = null;
      } else if (event.touches.length === 1) {
        start = { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY };
      }
    };
    const onMove = (event: TouchEvent) => {
      if (dragRef.current) {
        event.preventDefault();
        return;
      }
      if (pinch && event.touches.length === 2) {
        event.preventDefault();
        setHourHeight(Math.round(Math.min(120, Math.max(36, (pinch.height * distanceOf(event.touches)) / pinch.distance))));
      }
    };
    const onEnd = (event: TouchEvent) => {
      if (pinch && event.touches.length < 2) pinch = null;
      if (!start || dragRef.current || event.changedTouches.length !== 1) return;
      const dx = event.changedTouches[0]!.clientX - start.x;
      const dy = event.changedTouches[0]!.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) swipe(dx < 0 ? 1 : -1);
    };
    scroller.addEventListener("touchstart", onStart, { passive: true });
    scroller.addEventListener("touchmove", onMove, { passive: false });
    scroller.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      scroller.removeEventListener("touchstart", onStart);
      scroller.removeEventListener("touchmove", onMove);
      scroller.removeEventListener("touchend", onEnd);
    };
  }, []);

  const px = (minutes: number) => (minutes / 60) * hourHeight;

  /** The column and minute under a point (for drags). */
  const pointAt = (clientX: number, clientY: number, grab: number): { date: string; minutes: number } | null => {
    const index = columnRefs.current.findIndex((column) => {
      const rect = column?.getBoundingClientRect();
      return rect ? clientX >= rect.left && clientX < rect.right : false;
    });
    const column = columnRefs.current[index];
    const day = days[index];
    if (!column || !day) return null;
    const minutes = ((clientY - column.getBoundingClientRect().top) / hourHeight) * 60 - grab;
    return { date: day.date, minutes: Math.min(1440 - STEP, Math.max(0, snapMinutes(minutes, STEP))) };
  };

  /** The new end under a point while stretching (in the session's own column, at least one step long). */
  const endAt = (clientY: number, grab: number, date: string, startMinutes: number): number | null => {
    const column = columnRefs.current[days.findIndex((day) => day.date === date)];
    if (!column) return null;
    const minutes = ((clientY - column.getBoundingClientRect().top) / hourHeight) * 60 - grab;
    return Math.min(1440, Math.max(Math.ceil((startMinutes + STEP) / STEP) * STEP, snapMinutes(minutes, STEP)));
  };

  /**
   * Starts watching a press on a session (or on its bottom edge, to stretch
   * it): a mouse drags at once, a finger after holding still. A running
   * session can only be stretched.
   */
  const pressSession = (event: ReactPointerEvent, booking: CalendarBooking, date: string, mode: Drag["mode"] = "move") => {
    if (!props.canMove || toneOf(booking, now) !== "session" || event.button !== 0) return;
    if (mode === "move" && Date.parse(booking.startsAt) <= now) return;
    if (mode === "resize") event.stopPropagation();
    const column = (event.currentTarget as HTMLElement).closest("[data-column]")?.getBoundingClientRect();
    if (!column) return;
    const startMinutes = minuteOfDay(booking.startsAt, date);
    const edge = mode === "move" ? startMinutes : minuteOfDay(booking.endsAt, date);
    const grab = ((event.clientY - column.top) / hourHeight) * 60 - edge;
    const origin = { x: event.clientX, y: event.clientY };
    const touch = event.pointerType !== "mouse";
    let active = false;
    let timer: number | undefined;

    const begin = () => {
      active = true;
      if (touch) navigator.vibrate?.(12);
      setDrag({ booking, mode, grab, date, minutes: edge });
    };
    const move = (moveEvent: PointerEvent) => {
      if (!active) {
        const moved = Math.hypot(moveEvent.clientX - origin.x, moveEvent.clientY - origin.y);
        if (touch && moved > 8) return stop();
        if (!touch && moved > 4) begin();
        return;
      }
      if (mode === "resize") {
        const minutes = endAt(moveEvent.clientY, grab, date, startMinutes);
        if (minutes !== null) setDrag((current) => (current ? { ...current, minutes } : current));
        return;
      }
      const point = pointAt(moveEvent.clientX, moveEvent.clientY, grab);
      if (point) setDrag((current) => (current ? { ...current, ...point } : current));
    };
    const up = () => {
      const current = dragRef.current;
      stop();
      if (!active || !current) return;
      // The click that follows a drag (on the card or the column under it) isn't a tap.
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
      setDrag(null);
      const range = dragRange(current);
      if (range.start === Date.parse(booking.startsAt) && range.end === Date.parse(booking.endsAt)) return;
      props.onDrop(booking, new Date(range.start).toISOString(), new Date(range.end).toISOString());
    };
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    const cancel = () => {
      stop();
      if (active) setDrag(null);
    };
    if (touch) timer = window.setTimeout(begin, LONG_PRESS_MS);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  const columns = COLUMNS[days.length] ?? "grid-cols-7";
  const nowMinutes = minuteOfDay(now, today);
  const hasAllDay = days.some((day) => day.allDay.length > 0);
  const compact = days.length === 7;

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-surface">
      {/* Day headers (tap one for that day alone), with the tithi and nakshatra. */}
      <div className="flex border-b border-border [scrollbar-gutter:stable]">
        <div className="w-12 shrink-0 sm:w-14" />
        <div className={cn("grid min-w-0 flex-1", columns)}>
          {days.map((day) => {
            const isToday = day.date === today;
            const date = new Date(`${day.date}T00:00:00Z`);
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => props.onPickDay(day.date)}
                className="flex min-w-0 flex-col items-center gap-0.5 border-l border-border px-1 pb-2 pt-2.5 first:border-l-0 hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                <span className={cn("text-[11px] font-semibold uppercase tracking-wide", isToday ? "text-primary" : "text-muted")}>
                  {date.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}
                </span>
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-full font-display text-lg font-semibold tabular-nums",
                    isToday ? "bg-primary text-on-primary shadow-[0_6px_16px_-8px_rgb(var(--c-primary)/0.9)]" : "text-fg",
                  )}
                >
                  {date.getUTCDate()}
                </span>
                {showPanchang && day.astro ? (
                  <span className={cn("flex w-full min-w-0 items-center justify-center gap-1 text-[10px] leading-tight", day.astro.moon ? "text-accent-ink" : "text-muted")}>
                    <MoonMark moon={day.astro.moon} />
                    <span className="truncate">{compact ? day.astro.tithi.split(" ").at(-1) : `${day.astro.tithi} · ${day.astro.nakshatra}`}</span>
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {hasAllDay ? (
        <div className="flex border-b border-border bg-bg/60 [scrollbar-gutter:stable]">
          <div className="w-12 shrink-0 pt-1.5 text-center text-[10px] text-muted sm:w-14">{labels.allDay}</div>
          <div className={cn("grid min-w-0 flex-1", columns)}>
            {days.map((day) => (
              <div key={day.date} className="flex min-w-0 flex-col gap-1 border-l border-border p-1 first:border-l-0">
                {day.allDay.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!item.block}
                    onClick={() => item.block && props.onBlock(item.block)}
                    className={cn(
                      "truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium",
                      item.kind === "available" && "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
                      item.kind === "busy" && "bg-[repeating-linear-gradient(135deg,rgb(var(--c-border))_0_2px,transparent_2px_6px)] text-muted",
                      item.kind === "own" && "bg-primary/10 text-fg",
                      item.kind === "off" && "bg-[repeating-linear-gradient(135deg,rgb(var(--c-accent)/0.35)_0_2px,transparent_2px_7px)] text-accent-ink",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div ref={scrollRef} className="relative h-[62dvh] touch-pan-y overflow-y-auto overscroll-contain [scrollbar-gutter:stable] sm:h-[68dvh] lg:h-[calc(100dvh-15rem)]">
        <div className="flex" style={{ height: px(1440) }}>
          {/* The hours. */}
          <div className="relative w-12 shrink-0 sm:w-14">
            {HOURS.slice(1).map((hour) => (
              <span key={hour} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-muted" style={{ top: px(hour * 60) }}>
                {shortTime(instantAt(today, hour * 60))}
              </span>
            ))}
          </div>

          <div className={cn("relative grid min-w-0 flex-1", columns)}>
            {days.map((day, index) => (
              <div
                key={day.date}
                ref={(element) => {
                  columnRefs.current[index] = element;
                }}
                data-column
                className="relative border-l border-border first:border-l-0"
                onClick={(event) => {
                  if (event.target !== event.currentTarget || suppressClickRef.current) return;
                  const minutes = ((event.clientY - event.currentTarget.getBoundingClientRect().top) / hourHeight) * 60;
                  props.onSlot(day.date, Math.max(0, Math.min(1440 - 15, Math.floor(minutes / 15) * 15)));
                }}
              >
                {HOURS.map((hour) => (
                  <span key={hour} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-border/70" style={{ top: px(hour * 60) }} />
                ))}
                {day.closed.map((stretch) => (
                  <span key={`c${stretch.from}`} aria-hidden className="pointer-events-none absolute inset-x-0 bg-subtle/70" style={{ top: px(stretch.from), height: px(stretch.to - stretch.from) }} />
                ))}
                {day.timeOff.map((entry) => {
                  const clip = clipToDay(Date.parse(entry.startsAt), Date.parse(entry.endsAt), day.date);
                  return clip ? (
                    <span
                      key={entry.id}
                      className="pointer-events-none absolute inset-x-0 flex items-start bg-[repeating-linear-gradient(135deg,rgb(var(--c-accent)/0.28)_0_2px,transparent_2px_7px)] px-1.5 pt-1 text-[10px] font-semibold text-accent-ink"
                      style={{ top: px(clip.from), height: px(clip.to - clip.from) }}
                    >
                      {entry.note || labels.timeOff}
                    </span>
                  ) : null;
                })}
                {showRahu && day.astro ? <RahuBand day={day} px={px} labels={labels} /> : null}
                {day.blocks.map((block) => {
                  const clip = clipToDay(Date.parse(block.start), Date.parse(block.end), day.date);
                  if (!clip) return null;
                  const tappable = block.source === "booking";
                  return (
                    <button
                      key={block.id}
                      type="button"
                      disabled={!tappable}
                      onClick={() => props.onBlock(block)}
                      className={cn(
                        "absolute inset-x-0.5 overflow-hidden rounded-lg px-1.5 py-1 text-left text-[11px] leading-tight",
                        block.kind === "available" && "border-l-[3px] border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
                        block.kind === "busy" && "bg-[repeating-linear-gradient(135deg,rgb(var(--c-border))_0_2px,transparent_2px_6px)] text-muted",
                        block.kind === "own" && "border border-primary/30 bg-primary/[0.07] text-fg",
                        block.kind === "free" && "hidden",
                        !tappable && "pointer-events-none",
                      )}
                      style={{ top: px(clip.from), height: Math.max(px(clip.to - clip.from), 16) }}
                    >
                      <span className="font-semibold">{block.kind === "available" ? block.title || labels.available : block.title || labels.busy}</span>
                    </button>
                  );
                })}

                {layoutLanes(day.items).map((item) => (
                  <ItemCard key={item.id} item={item} day={day} px={px} props={props} onPress={pressSession} suppressClickRef={suppressClickRef} dragging={drag?.booking.id} />
                ))}

                {/* Where a dragged session would land: red where it clashes with another session or has passed. */}
                {drag && drag.date === day.date ? <DragGhost drag={drag} date={day.date} px={px} now={now} clashOf={props.clashOf} /> : null}

                {day.date === today && nowMinutes >= 0 && nowMinutes < 1440 ? (
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-rose-500" style={{ top: px(nowMinutes) }}>
                    <span className="absolute -left-1.5 -top-[7px] size-3 rounded-full bg-rose-500" />
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The dashed outline of where a dragged session would be, with its new times. */
function DragGhost({ drag, date, px, now, clashOf }: { drag: Drag; date: string; px: (minutes: number) => number; now: number; clashOf: TimeGridProps["clashOf"] }) {
  const range = dragRange(drag);
  const clip = clipToDay(range.start, range.end, date);
  if (!clip) return null;
  const wrong = clashOf(drag.booking, range.start, range.end) !== null || (drag.mode === "move" && range.start <= now) || range.end <= now;
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-1 z-20 rounded-xl border-2 border-dashed px-2 py-1 text-[11px] font-semibold shadow-lg",
        wrong ? "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300" : "border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
      )}
      style={{ top: px(clip.from), height: px(clip.to - clip.from) }}
    >
      {rangeLabel(range.start, range.end)}
    </div>
  );
}

/** A full moon, new moon or Ekadashi mark beside the tithi. */
function MoonMark({ moon }: { moon: AstroDay["moon"] }) {
  if (moon === "purnima") return <Moon className="size-3 shrink-0 fill-current" aria-hidden />;
  if (moon === "amavasya") return <CircleDot className="size-3 shrink-0" aria-hidden />;
  if (moon === "ekadashi") return <Sparkle className="size-3 shrink-0" aria-hidden />;
  return null;
}

function RahuBand({ day, px, labels }: { day: DayLayer; px: (minutes: number) => number; labels: CalendarLabels }) {
  if (!day.astro) return null;
  const clip = clipToDay(Date.parse(day.astro.rahu.start), Date.parse(day.astro.rahu.end), day.date);
  if (!clip) return null;
  return (
    <span
      className="pointer-events-none absolute inset-x-0 border-y border-rose-400/40 bg-rose-500/[0.07] px-1.5 text-right text-[9px] font-semibold uppercase tracking-wide text-rose-700/80 dark:text-rose-300/80"
      style={{ top: px(clip.from), height: px(clip.to - clip.from) }}
      title={fillTemplate(labels.rahuRange, { from: timeLabel(day.astro.rahu.start), to: timeLabel(day.astro.rahu.end) })}
    >
      {labels.rahuKaal}
    </span>
  );
}

/** A booking or a stack of requests in its lane. */
function ItemCard({
  item,
  day,
  px,
  props,
  onPress,
  suppressClickRef,
  dragging,
}: {
  item: DayItem & { lane: number; lanes: number };
  day: DayLayer;
  px: (minutes: number) => number;
  props: TimeGridProps;
  onPress: (event: ReactPointerEvent, booking: CalendarBooking, date: string, mode?: Drag["mode"]) => void;
  suppressClickRef: { current: boolean };
  dragging: string | undefined;
}) {
  const { labels, now, serviceNames } = props;
  const clip = clipToDay(item.start, item.end, day.date);
  if (!clip) return null;
  const height = Math.max(px(clip.to - clip.from), 22);
  const short = height < 44;
  const style = { top: px(clip.from), height, left: `calc(${(item.lane / item.lanes) * 100}% + 2px)`, width: `calc(${100 / item.lanes}% - 4px)` };

  if (item.kind === "stack") {
    const taken = item.takenBy !== null;
    return (
      <m.button
        type="button"
        layout
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={() => props.onStack(item)}
        className="group absolute z-[5] text-left focus-visible:outline-none"
        style={style}
      >
        {/* Cards fanned behind: more than one client wants this time. */}
        <span aria-hidden className="absolute inset-0 translate-x-1.5 translate-y-1 rounded-xl border border-accent/50 bg-accent/10 transition-transform group-hover:translate-x-2" />
        <span aria-hidden className="absolute inset-0 translate-x-[3px] translate-y-0.5 rounded-xl border border-accent/70 bg-accent/15 transition-transform group-hover:translate-x-1" />
        <span
          className={cn(
            "relative flex h-full flex-col overflow-hidden rounded-xl border-2 px-2 py-1 group-focus-visible:ring-2 group-focus-visible:ring-accent",
            taken ? "border-accent/60 bg-bg text-muted" : "border-accent bg-[linear-gradient(135deg,rgb(var(--c-accent)/0.32),rgb(var(--c-accent)/0.14))] text-fg",
          )}
        >
          <span className="flex items-center gap-1 text-[11px] font-bold">
            <span className="relative flex size-2 shrink-0">
              {!taken ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" /> : null}
              <span className="relative inline-flex size-2 rounded-full bg-accent" />
            </span>
            <span className="truncate">{fillTemplate(taken ? labels.stack.taken : labels.stack.count, { count: item.requests.length })}</span>
          </span>
          {!short ? <span className="truncate text-[11px] text-muted">{item.requests.map((request) => request.name.split(" ")[0]).join(", ")}</span> : null}
        </span>
      </m.button>
    );
  }

  const booking = item.booking;
  const tone = toneOf(booking, now);
  const movable = props.canMove && tone === "session" && Date.parse(booking.startsAt) > now;
  // Its end is in this column: the bottom edge stretches it.
  const stretchable = props.canMove && tone === "session" && clip.to === minuteOfDay(booking.endsAt, day.date);
  return (
    <m.button
      type="button"
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: dragging === booking.id ? 0.35 : 1, scale: 1 }}
      onPointerDown={(event) => onPress(event, booking, day.date)}
      onClick={() => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        props.onBooking(booking);
      }}
      className={cn(
        "group absolute z-[5] flex flex-col overflow-hidden rounded-xl border px-2 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        TONE_CLASS[tone],
        // A combo: the gold edge it has everywhere.
        booking.consultations && "ring-1 ring-inset ring-brand-gold/80",
        movable && "cursor-grab select-none active:cursor-grabbing [-webkit-touch-callout:none]",
      )}
      style={style}
    >
      {stretchable ? (
        <span
          aria-hidden
          onPointerDown={(event) => onPress(event, booking, day.date, "resize")}
          className="absolute inset-x-0 bottom-0 z-10 flex h-2.5 cursor-ns-resize select-none items-end justify-center pb-0.5 [-webkit-touch-callout:none]"
        >
          <span className="h-1 w-6 rounded-full bg-on-primary/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        </span>
      ) : null}
      <span className="flex min-w-0 items-center gap-1 text-[11px] font-bold leading-tight">
        {tone === "request" ? <span className="size-1.5 shrink-0 rounded-full bg-accent" /> : null}
        {booking.consultations ? <Layers className="size-3 shrink-0" aria-hidden /> : null}
        {booking.flag ? <AlertTriangle className="size-3 shrink-0 text-amber-400" aria-label={booking.flag.kind === "moved" ? labels.item.flagMoved : labels.item.flagRemoved} /> : null}
        <span className="truncate">{booking.name}</span>
      </span>
      {!short ? (
        <>
          <span className={cn("truncate text-[11px] leading-tight", tone === "session" ? "text-on-primary/80" : "text-muted")}>{rangeLabel(booking.startsAt, booking.endsAt)}</span>
          {height > 70 ? <span className={cn("truncate text-[11px] leading-tight", tone === "session" ? "text-on-primary/70" : "text-muted")}>{serviceNames[booking.serviceSlug] ?? booking.serviceSlug}</span> : null}
        </>
      ) : null}
    </m.button>
  );
}
