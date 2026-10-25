"use client";

import { useId } from "react";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, GeoPlace, Locale, UiDictionary } from "@/types";
import { DatePicker } from "../form/DatePicker";
import { fieldClass, hintClass, labelClass } from "../form/styles";
import { TimePicker } from "../form/TimePicker";
import { PlaceSearch } from "./PlaceSearch";

/** Birth details while they are being typed (the place is chosen from a list). */
export type BirthDraft = Omit<BirthDetails, "place"> & { place: GeoPlace | null };

/** An empty form. */
export const emptyBirth = (): BirthDraft => ({ name: "", date: "", time: "", place: null });

/** The draft as complete birth details, or null while something is missing. */
export const completeBirth = (draft: BirthDraft): BirthDetails | null =>
  draft.date && draft.time && draft.place ? { ...draft, place: draft.place } : null;

type BirthFieldsProps = {
  value: BirthDraft;
  onChange: (value: BirthDraft) => void;
  labels: UiDictionary["tools"]["form"];
  locale: Locale;
  /** Show the "choose a date / time / place" errors (after a submit attempt). */
  showErrors?: boolean;
  /** Ask for a name (left out in the Quick Kundli card to keep it short). */
  withName?: boolean;
  /** Fields side by side on wider screens. */
  compact?: boolean;
};

/** Error line under a picker after a submit attempt. */
const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";

/**
 * Name, date, time and place of birth — shared by every tool. Date and time
 * use our own pickers (month/year dropdowns, an explicit AM/PM); the place is
 * a search over the bundled city list.
 */
export function BirthFields({ value, onChange, labels, locale, showErrors, withName = true, compact }: BirthFieldsProps) {
  const ids = {
    name: useId(),
    date: useId(),
    dateError: useId(),
    time: useId(),
    timeError: useId(),
    place: useId(),
    timeHint: useId(),
  };
  const set = <K extends keyof BirthDraft>(key: K, next: BirthDraft[K]) => onChange({ ...value, [key]: next });
  const missingDate = Boolean(showErrors && !value.date);
  const missingTime = Boolean(showErrors && !value.time);
  // Birth dates end this year, so the year list opens near the top instead of at 2100.
  const maxDate = `${new Date().getFullYear()}-12-31`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {withName ? (
        <div className="sm:col-span-2">
          <label htmlFor={ids.name} className={labelClass}>
            {labels.name}
          </label>
          <input
            id={ids.name}
            value={value.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder={labels.namePlaceholder}
            autoComplete="name"
            maxLength={80}
            className={fieldClass}
          />
        </div>
      ) : null}
      <div>
        <label htmlFor={ids.date} className={labelClass}>
          {labels.date}
        </label>
        <DatePicker
          id={ids.date}
          value={value.date}
          onChange={(next) => set("date", next)}
          locale={locale}
          labels={labels.picker}
          max={maxDate}
          invalid={missingDate}
          describedBy={missingDate ? ids.dateError : undefined}
        />
        {missingDate ? (
          <p id={ids.dateError} className={errorClass}>
            {labels.picker.dateRequired}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor={ids.time} className={labelClass}>
          {labels.time}
        </label>
        <TimePicker
          id={ids.time}
          value={value.time}
          onChange={(next) => set("time", next)}
          labels={labels.picker}
          align="end"
          invalid={missingTime}
          describedBy={[missingTime && ids.timeError, !compact && ids.timeHint].filter(Boolean).join(" ") || undefined}
        />
        {missingTime ? (
          <p id={ids.timeError} className={errorClass}>
            {labels.picker.timeRequired}
          </p>
        ) : null}
      </div>
      {compact ? null : (
        <p id={ids.timeHint} className={cn(hintClass, "-mt-2 sm:col-span-2")}>
          {labels.timeHint}
        </p>
      )}
      <div className="sm:col-span-2">
        <PlaceSearch
          id={ids.place}
          value={value.place}
          onChange={(place) => set("place", place)}
          labels={labels}
          invalid={showErrors && !value.place}
        />
      </div>
    </div>
  );
}
