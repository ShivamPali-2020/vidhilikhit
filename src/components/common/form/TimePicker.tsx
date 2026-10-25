"use client";

import { ChevronDown, Clock } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import { Button } from "../Button";
import { panelClass, pickerSelectClass, triggerClass } from "./styles";
import { usePopover } from "./use-popover";

type PickerLabels = UiDictionary["tools"]["form"]["picker"];

type TimePickerProps = {
  /** Id of the trigger button (the field's label points at it). */
  id: string;
  /** 24-hour `HH:MM`, or "" while nothing is chosen. */
  value: string;
  onChange: (value: string) => void;
  labels: PickerLabels;
  invalid?: boolean;
  /** Id of a hint or error line under the field. */
  describedBy?: string;
  /** Which edge of the field the panel lines up with. */
  align?: "start" | "end";
};

type Period = "am" | "pm";
type TimeDraft = { hour: number | null; minute: number | null; period: Period | null };

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/** `"20:30"` → 8, 30, pm; `"00:15"` → 12, 15, am. */
const fromValue = (value: string): TimeDraft => {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return { hour: null, minute: null, period: null };
  const hours = Number(match[1]);
  return { hour: hours % 12 || 12, minute: Number(match[2]), period: hours < 12 ? "am" : "pm" };
};

const toValue = ({ hour, minute, period }: TimeDraft): string | null =>
  hour === null || minute === null || !period ? null : `${pad((hour % 12) + (period === "pm" ? 12 : 0))}:${pad(minute)}`;

/**
 * Time field with a small panel: hour, minute and an AM/PM switch that must
 * be chosen on purpose (a wrong AM/PM is the commonest cause of a wrong
 * Kundli), with a reminder that 12 AM is midnight. The value updates as soon
 * as all three are set.
 */
export function TimePicker({ id, value, onChange, labels, invalid, describedBy, align = "start" }: TimePickerProps) {
  const { open, setOpen, close, wrapperRef, triggerRef } = usePopover();
  const [draft, setDraft] = useState<TimeDraft>(() => fromValue(value));
  const panelId = useId();
  const hourRef = useRef<HTMLSelectElement>(null);
  const shown = fromValue(value);

  const show = () => {
    setDraft(fromValue(value));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => hourRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const update = (change: Partial<TimeDraft>) => {
    const next = { ...draft, ...change };
    // Choosing the hour first means "on the hour" until a minute is picked.
    if (change.hour !== undefined && next.minute === null) next.minute = 0;
    setDraft(next);
    const time = toValue(next);
    if (time) onChange(time);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={triggerClass}
      >
        <Clock className="size-4 shrink-0 text-accent-ink" aria-hidden />
        <span className={cn("truncate tabular-nums", value ? "text-fg" : "text-muted/80")}>
          {shown.hour !== null && shown.minute !== null && shown.period
            ? `${shown.hour}:${pad(shown.minute)} ${labels[shown.period]}`
            : labels.timePlaceholder}
        </span>
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={labels.chooseTime}
          className={cn(panelClass, "w-[18rem]", align === "end" ? "right-0" : "left-0")}
        >
          <div className="flex items-center gap-2">
            <div className="relative w-[4.5rem] shrink-0">
              <select
                ref={hourRef}
                aria-label={labels.hour}
                value={draft.hour ?? ""}
                onChange={(event) => update({ hour: Number(event.target.value) })}
                className={cn(pickerSelectClass, "tabular-nums")}
              >
                <option value="" disabled>
                  --
                </option>
                {HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {pad(hour)}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            </div>
            <span aria-hidden className="text-lg font-semibold text-muted">
              :
            </span>
            <div className="relative w-[4.5rem] shrink-0">
              <select
                aria-label={labels.minute}
                value={draft.minute ?? ""}
                onChange={(event) => update({ minute: Number(event.target.value) })}
                className={cn(pickerSelectClass, "tabular-nums")}
              >
                <option value="" disabled>
                  --
                </option>
                {MINUTES.map((minute) => (
                  <option key={minute} value={minute}>
                    {pad(minute)}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            </div>
            <div role="group" aria-label={labels.period} className="ml-auto flex rounded-xl border border-border p-0.5">
              {(["am", "pm"] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  aria-pressed={draft.period === period}
                  onClick={() => update({ period })}
                  className={cn(
                    "h-9 rounded-[0.6rem] px-2.5 text-sm font-semibold transition-colors",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    draft.period === period ? "bg-primary text-on-primary" : "text-muted hover:text-fg",
                  )}
                >
                  {labels[period]}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">{labels.noonHint}</p>
          <div className="mt-3 flex justify-end">
            <Button size="md" onClick={close} className="h-9 px-5">
              {labels.done}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
