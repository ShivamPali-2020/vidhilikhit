"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Eye, Plus, Radio, Video } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import { addDays } from "@/lib/booking-rules/slots";
import { clashFor, dayItems, dayStartOf, istDateOf, minuteOfDay, rangeOf, stepAnchor, viewDates, type DayItem } from "@/lib/calendar/calendar";
import type { AstroDay, AstroDayNames } from "@/lib/calendar/astro-days";
import { loadAvailability } from "@/lib/dashboard/availability-data";
import { loadCalendarBookings, loadTimeOffBetween, watchCalendar } from "@/lib/dashboard/calendar-data";
import { countRequests } from "@/lib/dashboard/dashboard-data";
import { minutesOf } from "@/lib/dashboard/hours";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AvailabilitySettings, CalendarBooking, CalendarGoogleResponse, CalendarView, GoogleBlock, TimeOffEntry } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Switch } from "../ui/controls";
import { timeLabel, type CalendarLabels } from "./parts";
import { BlockSheet, BookingSheet, MoveSheet, SlotSheet, StackSheet, type RangeFacts } from "./Sheets";
import { TimeGrid, type DayLayer } from "./TimeGrid";
import { MiniMonth, MonthView, ScheduleView } from "./Views";

type Layers = { closed: boolean; google: boolean; timeOff: boolean; panchang: boolean; rahu: boolean };
const DEFAULT_LAYERS: Layers = { closed: false, google: true, timeOff: true, panchang: true, rahu: false };
const VIEW_KEY = "dashboard:calendar:view";
const LAYERS_KEY = "dashboard:calendar:layers";

type Loaded = { bookings: CalendarBooking[]; timeOff: TimeOffEntry[] };
type Sheet =
  | { kind: "booking"; booking: CalendarBooking }
  | { kind: "stack"; stack: Extract<DayItem, { kind: "stack" }> }
  | { kind: "slot"; date: string; minutes: number }
  | { kind: "block"; block: GoogleBlock }
  | { kind: "move"; booking: CalendarBooking; startsAt: string; endsAt: string };

const readStored = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
};
const store = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: remembered for this visit only.
  }
};

/** After a change: keep what's on screen (it reloads), forget other dates (they load again when visited). */
const onlyLast = <T,>(current: { byKey: Record<string, T>; last: string | null; failed: string | null }) => {
  const kept = current.last ? current.byKey[current.last] : undefined;
  return { ...current, byKey: kept && current.last ? { [current.last]: kept } : {} };
};

/** Minutes of a day outside its weekly hours (shaded on the grid). */
const closedMinutes = (hours: AvailabilitySettings["hours"] | null, date: string): { from: number; to: number }[] => {
  if (!hours) return [];
  const open = [...(hours[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? [])].map(([from, to]) => ({ from: minutesOf(from), to: minutesOf(to) })).sort((a, b) => a.from - b.from);
  const closed: { from: number; to: number }[] = [];
  let cursor = 0;
  for (const stretch of open) {
    if (stretch.from > cursor) closed.push({ from: cursor, to: stretch.from });
    cursor = Math.max(cursor, stretch.to);
  }
  if (cursor < 1440) closed.push({ from: cursor, to: 1440 });
  return closed;
};

const titleOf = (view: CalendarView, dates: readonly string[], anchor: string) => {
  const month = (date: string, withYear = true) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
  if (view === "month") return month(anchor);
  const first = dates[0] ?? anchor;
  const last = dates.at(-1) ?? anchor;
  if (view === "day") return new Date(`${first}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return first.slice(0, 7) === last.slice(0, 7) ? month(first) : `${month(first, false)} – ${month(last)}`;
};

/**
 * The dashboard's Calendar (docs/dashboard/SKILL.md → Calendar): bookings by
 * day, three days, week, month or as a schedule, with Google Calendar's own
 * events, time off, the weekly hours and the day's tithi, nakshatra and Rahu
 * Kaal. Requests for the same time are one stacked card ("Who gets 10:00?");
 * an empty time offers New booking, Time off or a busy event; a session drags
 * to another time or stretches to another length. It updates live (Supabase
 * Realtime) on every device.
 */
export function CalendarPage({ serviceNames, astroNames }: { serviceNames: Record<string, string>; astroNames: AstroDayNames }) {
  const { token, content, isOwner } = useDashboard();
  const labels: CalendarLabels = content.calendarPage;

  const [now, setNow] = useState(() => Date.now());
  const today = istDateOf(now);
  const [wide, setWide] = useState(false);
  const [view, setView] = useState<CalendarView | null>(null);
  const [anchor, setAnchor] = useState(today);
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const [miniMonth, setMiniMonth] = useState(today);
  const [picking, setPicking] = useState(false);
  const [showLayers, setShowLayers] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);

  // The clock (the "now" line, what's next), and the device: computers open on a week, phones on three days.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    const query = window.matchMedia("(min-width: 1024px)");
    const apply = () => {
      setWide(query.matches);
      setView((current) => {
        const wanted = current ?? (readStored<{ view?: CalendarView }>(VIEW_KEY, {}).view || (query.matches ? "week" : "three"));
        return !query.matches && wanted === "week" ? "three" : wanted;
      });
    };
    const frame = requestAnimationFrame(() => {
      apply();
      setLayers(readStored(LAYERS_KEY, DEFAULT_LAYERS));
    });
    query.addEventListener("change", apply);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      query.removeEventListener("change", apply);
    };
  }, []);

  const currentView: CalendarView = wide && view === "three" ? "week" : !wide && view === "week" ? "three" : (view ?? (wide ? "week" : "three"));
  const dates = useMemo(() => viewDates(currentView, anchor), [currentView, anchor]);
  const { from, to } = rangeOf(dates);
  const key = `${from}|${to}`;

  // Bookings and time off for the dates shown (dates seen before come back at once; the last ones stay on screen while new ones load).
  const [loaded, setLoaded] = useState<{ byKey: Record<string, Loaded>; last: string | null; failed: string | null }>({ byKey: {}, last: null, failed: null });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([loadCalendarBookings(from, to), loadTimeOffBetween(from, to)]).then(
      ([bookings, timeOff]) => active && setLoaded((current) => ({ byKey: { ...current.byKey, [key]: { bookings, timeOff } }, last: key, failed: null })),
      () => active && setLoaded((current) => ({ ...current, failed: key })),
    );
    return () => {
      active = false;
    };
  }, [from, to, key, version]);
  const data = loaded.byKey[key] ?? null;
  const shown = data ?? (loaded.last ? (loaded.byKey[loaded.last] ?? null) : null);

  // Google's side, separately (the calendar works without it).
  const [google, setGoogle] = useState<{ key: string; response: CalendarGoogleResponse | null } | null>(null);
  useEffect(() => {
    let active = true;
    api.calendarGoogle(from, to, token).then(
      (response) => active && setGoogle({ key, response }),
      () => active && setGoogle({ key, response: null }),
    );
    return () => {
      active = false;
    };
  }, [from, to, key, token, version]);
  const googleNow = google?.key === key ? google.response : null;
  const blocks = layers.google ? (googleNow?.blocks ?? []) : [];

  // Live: a change anywhere reloads what's shown (other dates load again when visited).
  const [requests, setRequests] = useState<number | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setLoaded(onlyLast);
        setVersion((count) => count + 1);
      }, 400);
    };
    const stop = watchCalendar(() => {
      setLive(true);
      refresh();
    });
    const frame = requestAnimationFrame(() => setLive(true));
    const onFocus = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      stop();
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
  useEffect(() => {
    let active = true;
    countRequests().then(
      (count) => active && setRequests(count),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [version]);

  // The weekly hours (shading, "inside your hours").
  const [hours, setHours] = useState<AvailabilitySettings | null>(null);
  useEffect(() => {
    loadAvailability().then(
      (saved) => setHours(saved.settings),
      () => undefined,
    );
  }, []);

  // The astrology layer: worked out on this device, a few days at a time, only when switched on.
  const [astro, setAstro] = useState<Record<string, AstroDay>>({});
  const wantAstro = layers.panchang || layers.rahu;
  useEffect(() => {
    if (!wantAstro) return;
    let active = true;
    const missing = dates.filter((date) => !astro[date]);
    if (missing.length === 0) return;
    void import("@/lib/calendar/astro-days").then(({ astroDay }) => {
      let index = 0;
      const next = () => {
        if (!active) return;
        const chunk: Record<string, AstroDay> = {};
        for (const date of missing.slice(index, index + 4)) chunk[date] = astroDay(date, astroNames);
        index += 4;
        setAstro((current) => ({ ...current, ...chunk }));
        if (index < missing.length) window.setTimeout(next, 0);
      };
      next();
    });
    return () => {
      active = false;
    };
  }, [wantAstro, dates, astro, astroNames]);

  const go = (next: string, step: 1 | -1 = next >= anchor ? 1 : -1) => {
    setDirection(step);
    setAnchor(next);
    setMiniMonth(next);
  };
  const changeView = (next: CalendarView) => {
    setView(next);
    store(VIEW_KEY, { view: next });
  };
  const changeLayers = (change: Partial<Layers>) => {
    const next = { ...layers, ...change };
    setLayers(next);
    store(LAYERS_KEY, next);
  };
  const refresh = () => {
    setLoaded(onlyLast);
    setVersion((count) => count + 1);
  };
  const openDay = (date: string) => {
    go(date);
    changeView("day");
  };

  const bookings = shown?.bookings ?? [];
  const timeOff = layers.timeOff ? (shown?.timeOff ?? []) : [];
  const dayLayers: DayLayer[] = dates.map((date) => {
    const dayStart = dayStartOf(date);
    const dayEnd = dayStart + 86_400_000;
    const overlaps = (start: string, end: string) => Date.parse(start) < dayEnd && Date.parse(end) > dayStart;
    return {
      date,
      items: dayItems(bookings, date, layers.closed),
      blocks: blocks.filter((block) => !block.allDay && overlaps(block.start, block.end)),
      allDay: [
        ...blocks
          .filter((block) => block.allDay && overlaps(block.start, block.end) && block.kind !== "free")
          .map((block) => ({
            id: block.id,
            label: block.title ?? (block.kind === "available" ? labels.available : labels.busy),
            kind: block.kind === "available" ? ("available" as const) : block.kind === "own" ? ("own" as const) : ("busy" as const),
            block,
          })),
        ...timeOff.filter((entry) => entry.allDay && overlaps(entry.startsAt, entry.endsAt)).map((entry) => ({ id: entry.id, label: entry.note || labels.timeOff, kind: "off" as const })),
      ],
      timeOff: timeOff.filter((entry) => !entry.allDay && overlaps(entry.startsAt, entry.endsAt)),
      closed: closedMinutes(hours?.hours ?? null, date),
      astro: astro[date] ?? null,
    };
  });

  // The first hour shown: the earliest opening of the week, or 8 am.
  const firstHour = useMemo(() => {
    const opens = (hours?.hours ?? []).flatMap((day) => day.map(([open]) => minutesOf(open)));
    return opens.length > 0 ? Math.floor(Math.min(...opens) / 60) : 8;
  }, [hours]);

  /** How a stretch of time stands: inside the weekly hours (or a Google "Available" time), clashing with a confirmed session, busy in Google. */
  const rangeFacts = (start: number, end: number, booking: CalendarBooking | null): RangeFacts => {
    const date = istDateOf(start);
    const from = minuteOfDay(start, date);
    const to = Math.min(1440, minuteOfDay(end, date));
    const open = closedMinutes(hours?.hours ?? null, date).every((stretch) => from >= stretch.to || to <= stretch.from);
    const available = blocks.some((block) => block.kind === "available" && Date.parse(block.start) <= start && Date.parse(block.end) >= end);
    return {
      inside: !hours || open || available,
      clash: booking
        ? clashFor(bookings, booking, start, end)
        : (bookings.find((other) => other.status === "confirmed" && Date.parse(other.startsAt) < end && Date.parse(other.busyUntil) > start) ?? null),
      googleBusy: blocks.some((block) => (block.kind === "busy" || block.kind === "own") && Date.parse(block.start) < end && Date.parse(block.end) > start),
    };
  };

  // What an empty time is like, for its sheet (half an hour from there).
  const slotFacts = (date: string, minutes: number) => {
    const start = dayStartOf(date) + minutes * 60_000;
    return rangeFacts(start, start + 30 * 60_000, null);
  };

  // Today at a glance.
  const todays = bookings.filter((booking) => istDateOf(booking.startsAt) === today);
  const todaySessions = todays.filter((booking) => booking.status === "confirmed" || booking.status === "completed");
  const current = todaySessions.find((booking) => Date.parse(booking.startsAt) <= now && Date.parse(booking.endsAt) > now);
  const nextUp = todaySessions.find((booking) => Date.parse(booking.startsAt) > now);
  const focus = current ?? nextUp ?? null;
  const minutesAway = nextUp ? Math.max(1, Math.round((Date.parse(nextUp.startsAt) - now) / 60_000)) : 0;
  const joinUrl = focus?.meetUrl && (current || minutesAway <= 30) ? focus.meetUrl : null;
  const viewsHere: CalendarView[] = wide ? ["day", "week", "month", "schedule"] : ["day", "three", "month", "schedule"];
  const loading = !data && loaded.failed !== key;

  return (
    <div className="space-y-4">
      {/* The header + toolbar: crisp navigation and view switcher without horizontal scroll. */}
      <div className="rounded-3xl border border-border/85 bg-surface p-4 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => setPicking(!picking)}
              aria-expanded={picking}
              aria-label={labels.pickDate}
              className="flex items-center gap-1.5 rounded-full px-1 py-1 font-display text-2xl font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-3xl xl:pointer-events-none"
            >
              <span className="truncate">{titleOf(currentView, dates, anchor)}</span>
              <ChevronDown className={cn("size-5 shrink-0 text-muted transition-transform xl:hidden", picking && "rotate-180")} aria-hidden />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {live ? (
              <span className="hidden items-center gap-1 rounded-full bg-emerald-600/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 sm:inline-flex">
                <Radio className="size-3" aria-hidden />
                {labels.live}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => go(today)}
              className="h-10 rounded-full border border-border bg-bg px-4 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {labels.today}
            </button>
            <button type="button" onClick={() => go(stepAnchor(currentView, anchor, -1), -1)} aria-label={labels.previous} className="grid size-10 place-items-center rounded-full text-fg hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => go(stepAnchor(currentView, anchor, 1), 1)} aria-label={labels.next} className="grid size-10 place-items-center rounded-full text-fg hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
        </header>

        <AnimatePresence initial={false}>
          {picking ? (
            <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 overflow-hidden rounded-2xl border border-border bg-bg p-3 xl:hidden">
              <MiniMonth
                month={miniMonth}
                onMonth={setMiniMonth}
                selected={dates}
                today={today}
                marked={new Set(bookings.map((booking) => istDateOf(booking.startsAt)))}
                labels={labels}
                onPick={(date) => {
                  go(date);
                  setPicking(false);
                }}
              />
            </m.div>
          ) : null}
        </AnimatePresence>

        {/* Views and layers: 2x2 grid on phones, inline bar on tablets/desktops. */}
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div role="radiogroup" aria-label={labels.view} className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-subtle p-1 sm:inline-flex sm:w-auto sm:gap-0 sm:rounded-full">
              {viewsHere.map((option) => (
                <label key={option} className="relative flex h-9 cursor-pointer items-center justify-center rounded-xl px-3.5 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent sm:rounded-full">
                  <input type="radio" name="calendar-view" className="sr-only" checked={currentView === option} onChange={() => changeView(option)} />
                  {currentView === option ? <m.span layoutId="calendar-view" className="absolute inset-0 rounded-xl bg-surface shadow-sm sm:rounded-full" transition={{ type: "spring", stiffness: 480, damping: 36 }} /> : null}
                  <span className={cn("relative", currentView === option ? "text-fg" : "text-muted")}>{labels.views[option]}</span>
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowLayers(!showLayers)}
              aria-expanded={showLayers}
              className={cn("inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors sm:w-auto", showLayers ? "border-primary bg-primary/10 text-fg" : "border-border bg-bg text-fg hover:border-accent-ink/50")}
            >
              <Eye className="size-4" aria-hidden />
              {labels.show}
            </button>
          </div>
          <Link href="/dashboard/booking/new/" className="hidden h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary shadow-[0_10px_30px_-12px_rgb(var(--c-primary)/0.7)] sm:inline-flex">
            <Plus className="size-4" aria-hidden />
            {labels.newBooking}
          </Link>
        </div>

        <AnimatePresence initial={false}>
          {showLayers ? (
            <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 overflow-hidden">
              <ul className="grid gap-2 rounded-2xl border border-border bg-bg p-3.5 sm:grid-cols-2 xl:grid-cols-3">
                {(["google", "timeOff", "closed", "panchang", "rahu"] as const).map((layer) => (
                  <li key={layer} className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5">
                    <span className="text-sm text-fg">{labels.layers[layer]}</span>
                    <Switch checked={layers[layer]} onChange={(on) => changeLayers({ [layer]: on })} label={labels.layers[layer]} />
                  </li>
                ))}
              </ul>
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Today at a glance. */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 font-semibold text-fg">
          <CalendarDays className="size-4 text-primary" aria-hidden />
          {todaySessions.length === 0 ? labels.strip.noSessions : fillTemplate(todaySessions.length === 1 ? labels.strip.sessionsOne : labels.strip.sessionsMany, { count: todaySessions.length })}
        </span>
        {requests ? (
          <Link href="/dashboard/bookings/?tab=requests" className="inline-flex items-center gap-1.5 rounded-full bg-accent/20 px-3 py-1.5 font-semibold text-accent-ink hover:bg-accent/30">
            <span className="size-2 animate-pulse rounded-full bg-accent" />
            {fillTemplate(requests === 1 ? labels.strip.requestsOne : labels.strip.requestsMany, { count: requests })}
          </Link>
        ) : null}
        {focus ? (
          <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-fg">
            <span className="truncate">
              {current ? fillTemplate(labels.strip.now, { name: focus.name }) : fillTemplate(labels.strip.next, { name: focus.name, time: timeLabel(focus.startsAt) })}
              {!current && minutesAway <= 60 ? ` · ${fillTemplate(labels.strip.startsIn, { minutes: minutesAway })}` : ""}
            </span>
            {joinUrl ? (
              <a href={joinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                <Video className="size-3.5" aria-hidden />
                {labels.strip.join}
              </a>
            ) : null}
          </span>
        ) : null}
      </div>

      {googleNow && !googleNow.connected && layers.google ? (
        <p className="rounded-2xl bg-subtle px-4 py-2.5 text-xs text-muted">
          {labels.googleOff}{" "}
          {isOwner ? (
            <Link href="/dashboard/settings/" className="font-semibold text-accent-ink underline-offset-2 hover:underline">
              {labels.connect}
            </Link>
          ) : null}
        </p>
      ) : null}
      {googleNow?.unavailable || (google?.key === key && google.response === null) ? <p className="rounded-2xl bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">{labels.googleDown}</p> : null}

      <div className="xl:flex xl:items-start xl:gap-6">
        {/* Desktops (xl+): sticky mini-month sidebar & colour legend. Smaller laptops use the inline picker in the header. */}
        <aside className="hidden w-64 shrink-0 space-y-4 xl:sticky xl:top-8 xl:block">
          <div className="rounded-3xl border border-border bg-surface p-3">
            <MiniMonth month={miniMonth} onMonth={setMiniMonth} selected={dates} today={today} marked={new Set(bookings.map((booking) => istDateOf(booking.startsAt)))} labels={labels} onPick={(date) => go(date)} />
          </div>
          <ul className="space-y-2 rounded-3xl border border-border bg-surface p-4 text-xs text-muted">
            <Legend swatch="bg-primary" text={labels.sheet.status.confirmed} />
            <Legend swatch="bg-accent" text={labels.item.request} />
            <Legend swatch="border border-dashed border-primary/60 bg-surface" text={labels.item.paymentLink} />
            <Legend swatch="bg-[repeating-linear-gradient(135deg,rgb(var(--c-border))_0_2px,transparent_2px_6px)] border border-border" text={labels.busy} />
            <Legend swatch="border-l-[3px] border-emerald-500 bg-emerald-500/15" text={labels.available} />
            <Legend swatch="bg-[repeating-linear-gradient(135deg,rgb(var(--c-accent)/0.4)_0_2px,transparent_2px_7px)]" text={labels.timeOff} />
            {layers.rahu ? <Legend swatch="bg-rose-500/15 border border-rose-400/40" text={labels.rahuKaal} /> : null}
          </ul>
        </aside>

        <div className="relative min-w-0 flex-1">
          {loaded.failed === key && !data ? (
            <div className="rounded-3xl border border-border bg-surface px-5 py-10 text-center">
              <p className="text-sm text-muted">{labels.error}</p>
              <button type="button" onClick={refresh} className="mt-3 h-10 rounded-full border border-border px-4 text-sm font-semibold text-fg hover:border-accent-ink/50">
                {labels.retry}
              </button>
            </div>
          ) : !view || !shown ? (
            <div className="grid h-[50dvh] place-items-center rounded-3xl border border-border bg-surface text-sm text-muted">{labels.loading}</div>
          ) : (
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <m.div
                key={`${currentView}-${dates[0]}`}
                custom={direction}
                initial={{ opacity: 0, x: direction * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -28 }}
                transition={{ type: "spring", stiffness: 420, damping: 38 }}
                className={cn(loading && "opacity-70")}
              >
                {currentView === "month" ? (
                  <MonthView anchor={anchor} today={today} bookings={bookings} astro={astro} showPanchang={layers.panchang} showClosed={layers.closed} now={now} labels={labels} onPickDay={openDay} />
                ) : currentView === "schedule" ? (
                  <ScheduleView
                    anchor={anchor}
                    today={today}
                    bookings={bookings}
                    astro={astro}
                    showPanchang={layers.panchang}
                    showClosed={layers.closed}
                    now={now}
                    labels={labels}
                    serviceNames={serviceNames}
                    onBooking={(booking) => setSheet({ kind: "booking", booking })}
                    onStack={(stack) => setSheet({ kind: "stack", stack })}
                    onLater={() => go(addDays(anchor, 14), 1)}
                  />
                ) : (
                  <TimeGrid
                    days={dayLayers}
                    labels={labels}
                    serviceNames={serviceNames}
                    now={now}
                    today={today}
                    showRahu={layers.rahu}
                    showPanchang={layers.panchang}
                    firstHour={firstHour}
                    canMove
                    onSlot={(date, minutes) => setSheet({ kind: "slot", date, minutes })}
                    onBooking={(booking) => setSheet({ kind: "booking", booking })}
                    onStack={(stack) => setSheet({ kind: "stack", stack })}
                    onBlock={(block) => setSheet({ kind: "block", block })}
                    onPickDay={openDay}
                    onSwipe={(step) => go(stepAnchor(currentView, anchor, step), step)}
                    clashOf={(booking, start, end) => clashFor(bookings, booking, start, end)}
                    onDrop={(booking, startsAt, endsAt) => setSheet({ kind: "move", booking, startsAt, endsAt })}
                  />
                )}
              </m.div>
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Phones: New booking floats above the tab bar. */}
      <Link
        href="/dashboard/booking/new/"
        aria-label={labels.newBooking}
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 grid size-14 place-items-center rounded-2xl bg-primary text-on-primary shadow-[0_16px_40px_-14px_rgb(var(--c-primary)/0.9)] transition-transform active:scale-95 sm:hidden"
      >
        <Plus className="size-6" aria-hidden />
      </Link>

      {sheet?.kind === "booking" ? (
        <BookingSheet
          booking={sheet.booking}
          labels={labels}
          serviceNames={serviceNames}
          now={now}
          onClose={() => setSheet(null)}
          onChanged={refresh}
          onChangeTime={() => setSheet({ kind: "move", booking: sheet.booking, startsAt: sheet.booking.startsAt, endsAt: sheet.booking.endsAt })}
        />
      ) : null}
      {sheet?.kind === "stack" ? <StackSheet stack={sheet.stack} labels={labels} serviceNames={serviceNames} onClose={() => setSheet(null)} onChanged={refresh} /> : null}
      {sheet?.kind === "slot" ? (
        <SlotSheet
          date={sheet.date}
          minutes={sheet.minutes}
          labels={labels}
          googleConnected={Boolean(googleNow?.connected)}
          onClose={() => setSheet(null)}
          onChanged={refresh}
          {...slotFacts(sheet.date, sheet.minutes)}
        />
      ) : null}
      {sheet?.kind === "block" ? <BlockSheet block={sheet.block} labels={labels} now={now} onClose={() => setSheet(null)} onChanged={refresh} /> : null}
      {sheet?.kind === "move" ? (
        <MoveSheet
          key={`${sheet.booking.id}-${sheet.startsAt}-${sheet.endsAt}`}
          booking={sheet.booking}
          startsAt={sheet.startsAt}
          endsAt={sheet.endsAt}
          labels={labels}
          now={now}
          factsFor={(booking, start, end) => rangeFacts(start, end, booking)}
          onClose={() => setSheet(null)}
          onChanged={refresh}
        />
      ) : null}
    </div>
  );
}

function Legend({ swatch, text }: { swatch: string; text: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <span aria-hidden className={cn("size-3.5 shrink-0 rounded", swatch)} />
      {text}
    </li>
  );
}
