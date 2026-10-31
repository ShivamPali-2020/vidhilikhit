"use client";

import { Clock3, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { availabilityChoices, bookingConfig } from "@/config/booking.config";
import { dayHoursProblem } from "@/lib/booking-rules/availability";
import { localDate } from "@/lib/booking-rules/slots";
import { addTimeOff, loadAvailability, loadTimeOff, removeTimeOff, saveAvailability } from "@/lib/dashboard/availability-data";
import { loadActiveBetween } from "@/lib/dashboard/dashboard-data";
import { weekdayName } from "@/lib/dashboard/hours";
import { fillTemplate, formatDateTime } from "@/lib/format";
import type { AvailabilitySettings, DashboardBooking, SavedAvailability, TimeOffEntry } from "@/types";
import { CalendarCard } from "../CalendarCard";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { OpenTimesPreview, type PreviewService } from "./OpenTimesPreview";
import { SessionRules } from "./SessionRules";
import { TimeOffCard } from "./TimeOffCard";
import { WeeklyHours } from "./WeeklyHours";

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; saved: SavedAvailability; timeOff: TimeOffEntry[]; bookings: DashboardBooking[]; loadedAt: number };

/** How far ahead the page looks for bookings (the longest booking window offered). */
const LOOK_AHEAD_DAYS = Math.max(...availabilityChoices.maxDaysAhead);

const same = (a: AvailabilitySettings, b: AvailabilitySettings) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Availability (`/dashboard/availability/`): the weekly hours, the session
 * rules and time off, with a live preview of the times a client would see.
 * Hours and rules are edited as a draft and saved together (the save bar);
 * time off is added and removed straight away, with Undo. The backend reads
 * all of it whenever it works out open times, so the booking page follows
 * at once.
 */
export function AvailabilityPage({ services }: { services: PreviewService[] }) {
  const { content } = useDashboard();
  const a = content.availability;
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<AvailabilitySettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const now = Date.now();
    Promise.all([loadAvailability(), loadTimeOff(now), loadActiveBetween(now, now + LOOK_AHEAD_DAYS * 86_400_000)]).then(
      ([saved, timeOff, bookings]) => {
        if (!active) return;
        setLoad({ status: "ready", saved, timeOff, bookings, loadedAt: now });
        setDraft(saved.settings);
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-semibold text-fg">{a.title}</h1>
        <p className="mt-1 max-w-2xl text-muted">{a.text}</p>
      </div>
      {load.status === "ready" ? (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1.5 text-xs font-medium text-muted">
          <Clock3 className="size-3.5 text-accent-ink" aria-hidden />
          {load.saved.saved && load.saved.updatedAt ? fillTemplate(a.savedAt, { time: formatDateTime(load.saved.updatedAt, "en", IST) }) : a.fromFile}
        </p>
      ) : null}
    </header>
  );

  if (load.status !== "ready" || !draft) {
    return (
      <div className="space-y-6">
        {header}
        {load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{content.gate.error}</p>
            <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {a.loading}
          </p>
        )}
      </div>
    );
  }

  const { saved, timeOff, bookings, loadedAt } = load;
  const dirty = !same(draft, saved.settings);
  const valid = draft.hours.every((day) => dayHoursProblem(day, availabilityChoices.maxRangesPerDay) === null);
  const today = localDate(loadedAt, bookingConfig);

  const change = (patch: Partial<AvailabilitySettings>) => setDraft({ ...draft, ...patch });

  const copyDay = (weekday: number) => {
    const before = draft;
    const targets = draft.hours.map((day, index) => index !== weekday && day.length > 0);
    const count = targets.filter(Boolean).length;
    if (count === 0) {
      toast({ text: a.hours.copiedNone, tone: "error" });
      return;
    }
    const source = draft.hours[weekday];
    setDraft({ ...draft, hours: draft.hours.map((day, index) => (targets[index] ? source : day)) as unknown as AvailabilitySettings["hours"] });
    toast({
      text: fillTemplate(a.hours.copied, { day: weekdayName(weekday), count }),
      action: { label: content.common.undo, run: () => setDraft(before) },
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const next = await saveAvailability(draft);
      setLoad({ ...load, saved: next });
      toast({ text: a.savedToast });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const setTimeOff = (update: (list: TimeOffEntry[]) => TimeOffEntry[]) =>
    setLoad((current) => (current.status === "ready" ? { ...current, timeOff: update(current.timeOff).sort((x, y) => x.startsAt.localeCompare(y.startsAt)) } : current));

  const add = async (entry: Omit<TimeOffEntry, "id">) => {
    try {
      const created = await addTimeOff(entry);
      setTimeOff((list) => [...list, created]);
      toast({ text: a.timeOff.added });
      return true;
    } catch {
      toast({ text: content.common.error, tone: "error" });
      return false;
    }
  };

  const remove = async (entry: TimeOffEntry) => {
    setTimeOff((list) => list.filter((item) => item.id !== entry.id));
    try {
      await removeTimeOff(entry.id);
      toast({
        text: a.timeOff.removed,
        action: {
          label: content.common.undo,
          run: () => {
            addTimeOff(entry).then(
              (restored) => setTimeOff((list) => [...list, restored]),
              () => toast({ text: content.common.error, tone: "error" }),
            );
          },
        },
      });
    } catch {
      setTimeOff((list) => [...list, entry]);
      toast({ text: content.common.error, tone: "error" });
    }
  };

  return (
    <div className="space-y-6">
      {header}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Panel title={a.hours.title} text={a.hours.text} className="lg:col-start-1">
          <WeeklyHours hours={draft.hours} onChange={(hours) => change({ hours })} onCopy={copyDay} labels={a.hours} />
        </Panel>
        <Panel title={a.rules.title} className="lg:col-start-1">
          <SessionRules settings={draft} onChange={change} labels={a.rules} />
        </Panel>
        <div className="space-y-6 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <Panel title={a.preview.title} text={a.preview.text}>
            <OpenTimesPreview
              settings={draft}
              sessions={bookings}
              timeOff={timeOff}
              services={services}
              now={loadedAt}
              unsaved={dirty}
              labels={a.preview}
              timeLabels={content.time}
            />
          </Panel>
          <CalendarCard />
        </div>
        <div className="lg:col-start-1">
          <TimeOffCard
            entries={timeOff}
            bookings={bookings}
            today={today}
            now={loadedAt}
            onAdd={add}
            onRemove={remove}
            labels={a.timeOff}
          />
        </div>
      </div>
      <SaveBar open={dirty} saving={saving} canSave={valid} onSave={save} onDiscard={() => setDraft(saved.settings)} labels={content.common} />
    </div>
  );
}
