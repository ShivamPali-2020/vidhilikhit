"use client";

import { availabilityChoices } from "@/config/booking.config";
import { fillTemplate } from "@/lib/format";
import type { AvailabilitySettings } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { ChoiceChips } from "../ui/controls";

type Labels = DashboardContent["availability"]["rules"];
type Rule = "gapMinutes" | "stepMinutes" | "minNoticeMinutes" | "maxDaysAhead";

/** The offered values, plus a saved one that isn't among them (set before, or in the database), in order. */
const withValue = (values: readonly number[], value: number) => (values.includes(value) ? [...values] : [...values, value].sort((a, b) => a - b));

/** "None", "2 h", "1 day"… for a notice in minutes. */
const noticeLabel = (minutes: number, labels: Labels) => {
  if (minutes === 0) return labels.none;
  if (minutes % 1440 === 0) return minutes === 1440 ? labels.day : fillTemplate(labels.days, { count: minutes / 1440 });
  if (minutes % 60 === 0) return fillTemplate(labels.hours, { count: minutes / 60 });
  return fillTemplate(labels.minutes, { count: minutes });
};

/**
 * The four session rules as rows of choices: the break after each session,
 * the start-time step, the minimum notice and the booking window.
 */
export function SessionRules({ settings, onChange, labels }: { settings: AvailabilitySettings; onChange: (change: Partial<AvailabilitySettings>) => void; labels: Labels }) {
  const rows: { rule: Rule; copy: { label: string; hint: string }; label: (value: number) => string }[] = [
    { rule: "gapMinutes", copy: labels.gap, label: (value) => (value === 0 ? labels.none : fillTemplate(labels.minutes, { count: value })) },
    { rule: "stepMinutes", copy: labels.step, label: (value) => fillTemplate(labels.every, { count: value }) },
    { rule: "minNoticeMinutes", copy: labels.notice, label: (value) => noticeLabel(value, labels) },
    { rule: "maxDaysAhead", copy: labels.window, label: (value) => fillTemplate(labels.days, { count: value }) },
  ];
  return (
    <div className="divide-y divide-border">
      {rows.map(({ rule, copy, label }) => (
        <div key={rule} className="grid grid-cols-1 gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:gap-6">
          <div>
            <p className="font-semibold text-fg">{copy.label}</p>
            <p className="mt-0.5 text-sm text-muted">{copy.hint}</p>
          </div>
          <ChoiceChips
            label={copy.label}
            value={settings[rule]}
            choices={withValue(availabilityChoices[rule], settings[rule]).map((value) => ({ value, label: label(value) }))}
            onChange={(value) => onChange({ [rule]: value })}
          />
        </div>
      ))}
    </div>
  );
}
