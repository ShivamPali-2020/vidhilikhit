"use client";

import { Eye } from "lucide-react";
import { useMemo, useState } from "react";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { TimePicker } from "@/components/section/booking/TimePicker";
import { bookingConfig } from "@/config/booking.config";
import { timeOffBusy, withSettings } from "@/lib/booking-rules/availability";
import { openSlots } from "@/lib/booking-rules/slots";
import { fillTemplate } from "@/lib/format";
import type { AvailabilitySettings, DashboardBooking, TimeOffEntry } from "@/types";
import type { DashboardContent } from "../dashboard.schema";

/** A consultation the preview can show times for. */
export type PreviewService = { slug: string; name: string; durationMinutes: number };

type OpenTimesPreviewProps = {
  settings: AvailabilitySettings;
  /** Confirmed sessions (requests don't take a time). */
  sessions: DashboardBooking[];
  timeOff: TimeOffEntry[];
  services: PreviewService[];
  /** When the page loaded: the preview's "now", so it doesn't jump while editing. */
  now: number;
  /** Whether it shows unsaved changes. */
  unsaved: boolean;
  labels: DashboardContent["availability"]["preview"];
  timeLabels: DashboardContent["time"];
};

/**
 * The booking page's own time picker, fed with the settings being edited:
 * what a client would see for the chosen consultation, worked out here with
 * the same rules the backend uses (confirmed sessions and time off left out;
 * Google Calendar's busy times are added by the backend).
 */
export function OpenTimesPreview({ settings, sessions, timeOff, services, now, unsaved, labels, timeLabels }: OpenTimesPreviewProps) {
  const [slug, setSlug] = useState(services[0]?.slug ?? "");
  const service = services.find((item) => item.slug === slug) ?? services[0];
  const days = useMemo(
    () =>
      service
        ? openSlots({
            rules: withSettings(bookingConfig, settings),
            durationMinutes: service.durationMinutes,
            now,
            busy: [
              ...sessions.filter((item) => item.status === "confirmed").map((item) => ({ start: Date.parse(item.startsAt), end: Date.parse(item.busyUntil) })),
              ...timeOffBusy(timeOff),
            ],
          })
        : [],
    [service, settings, sessions, timeOff, now],
  );
  const [date, setDate] = useState<string | null>(null);
  const shown = days.some((day) => day.date === date) ? date : (days.find((day) => day.slots.length > 0)?.date ?? days[0]?.date ?? null);
  const [slot, setSlot] = useState<string | null>(null);

  return (
    <div>
      {unsaved ? (
        <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-ink">
          <Eye className="size-3.5" aria-hidden />
          {labels.unsaved}
        </p>
      ) : null}
      <label className="block">
        <span className="text-sm font-medium text-fg">{labels.service}</span>
        <NativeSelect
          className="mt-1.5"
          label={labels.service}
          value={service?.slug ?? ""}
          onChange={(value) => {
            setSlug(value);
            setSlot(null);
          }}
          options={services.map((item) => ({ value: item.slug, label: fillTemplate(labels.serviceOption, { name: item.name, count: item.durationMinutes }) }))}
        />
      </label>
      <div className="mt-5">
        <TimePicker
          days={days}
          date={shown}
          onDate={(value) => {
            setDate(value);
            setSlot(null);
          }}
          slot={slot}
          onSlot={setSlot}
          labels={timeLabels}
          locale="en"
          visitorZone={null}
          compact
        />
      </div>
    </div>
  );
}
