"use client";

import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import { NativeSelect } from "./NativeSelect";

type TimeSelectProps = {
  /** 24-hour `HH:MM`. */
  value: string;
  onChange: (value: string) => void;
  labels: UiDictionary["tools"]["form"]["picker"];
  /** Fills the other parts when only one is chosen on an empty field (24-hour `HH:MM`). */
  fallback?: string;
  invalid?: boolean;
};

type Period = "am" | "pm";
type Parts = { hour: number; minute: number; period: Period };

const pad = (n: number) => String(n).padStart(2, "0");

/** `"20:30"` → 8, 30, pm. */
const split = (value: string): Parts | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  return { hour: hours % 12 || 12, minute: Number(match[2]), period: hours < 12 ? "am" : "pm" };
};

const HOURS = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
const MINUTES = Array.from({ length: 60 }, (_, i) => ({ value: pad(i), label: pad(i) }));

/**
 * Time of birth as hour and minute dropdowns plus an AM/PM switch, side by
 * side with no pop-up. Forms start it at 12:00 PM, so most visitors only
 * change the hour; the hint under it explains 12 AM and 12 PM.
 */
export function TimeSelect({ value, onChange, labels, fallback = "12:00", invalid }: TimeSelectProps) {
  const current = split(value);
  const base = current ?? split(fallback) ?? { hour: 12, minute: 0, period: "pm" };

  const set = (change: Partial<Parts>) => {
    const next = { ...base, ...change };
    onChange(`${pad((next.hour % 12) + (next.period === "pm" ? 12 : 0))}:${pad(next.minute)}`);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
      <NativeSelect
        label={labels.hour}
        placeholder={labels.hour}
        value={current ? String(current.hour) : ""}
        options={HOURS}
        onChange={(hour) => set({ hour: Number(hour) })}
        invalid={invalid && !current}
      />
      <NativeSelect
        label={labels.minute}
        placeholder={labels.minute}
        value={current ? pad(current.minute) : ""}
        options={MINUTES}
        onChange={(minute) => set({ minute: Number(minute) })}
        invalid={invalid && !current}
      />
      <div role="group" aria-label={labels.period} className="flex h-12 gap-1 rounded-2xl border border-border bg-bg p-1">
        {(["am", "pm"] as const).map((period) => (
          <button
            key={period}
            type="button"
            aria-pressed={current?.period === period}
            onClick={() => set({ period })}
            className={cn(
              "min-w-[2.75rem] rounded-xl px-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              current?.period === period ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            {labels[period]}
          </button>
        ))}
      </div>
    </div>
  );
}
