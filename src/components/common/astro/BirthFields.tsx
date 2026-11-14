"use client";

import { useId } from "react";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, GeoPlace, Locale, UiDictionary } from "@/types";
import { DateSelect } from "../form/DateSelect";
import { fieldClass, hintClass, labelClass } from "../form/styles";
import { TimeSelect } from "../form/TimeSelect";
import { PlaceSearch } from "./PlaceSearch";

/** Birth details while they are being typed (the place is chosen from a list). */
export type BirthDraft = Omit<BirthDetails, "place"> & { place: GeoPlace | null };

/** Where the time of birth starts (12:00 PM, the usual stand-in for an unknown time); the hint asks for the exact time. */
export const DEFAULT_TIME = "12:00";

/** An empty form (the time starts at `DEFAULT_TIME`). */
export const emptyBirth = (): BirthDraft => ({ name: "", date: "", time: DEFAULT_TIME, place: null });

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
  /** Narrow form (Kundli Milan, Quick Kundli): one field per row at every width. */
  compact?: boolean;
};

/** Error line under a field after a submit attempt. */
const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";

/**
 * Name, date, time and place of birth - shared by every tool. Date and time
 * are dropdowns that stay on screen (Day · Month · Year, and Hour · Minute ·
 * AM/PM starting at 12:00 PM): nothing pops up, so nothing jumps on a phone.
 * The place is a search over the bundled city list.
 */
export function BirthFields({ value, onChange, labels, locale, showErrors, withName = true, compact }: BirthFieldsProps) {
  const ids = { name: useId(), dateError: useId(), timeHint: useId(), timeError: useId(), place: useId() };
  const set = <K extends keyof BirthDraft>(key: K, next: BirthDraft[K]) => onChange({ ...value, [key]: next });
  const missingDate = Boolean(showErrors && !value.date);
  const missingTime = Boolean(showErrors && !value.time);
  // Birth dates end this year, so the year list starts at this year.
  const maxDate = `${new Date().getFullYear()}-12-31`;
  // Spans both columns of the two-column layout (a span in the one-column layout would add a column).
  const wide = compact ? undefined : "md:col-span-2";

  return (
    <div className={cn("grid gap-5", !compact && "md:grid-cols-2 md:gap-x-4")}>
      {withName ? (
        <div className={wide}>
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
      <fieldset className="min-w-0" aria-describedby={missingDate ? ids.dateError : undefined}>
        <legend className={labelClass}>{labels.date}</legend>
        <div className="mt-1.5">
          <DateSelect
            value={value.date}
            onChange={(next) => set("date", next)}
            locale={locale}
            labels={labels.picker}
            max={maxDate}
            invalid={missingDate}
          />
        </div>
        {missingDate ? (
          <p id={ids.dateError} className={errorClass}>
            {labels.picker.dateRequired}
          </p>
        ) : null}
      </fieldset>
      <fieldset
        className="min-w-0"
        aria-describedby={[missingTime && ids.timeError, ids.timeHint].filter(Boolean).join(" ")}
      >
        <legend className={labelClass}>{labels.time}</legend>
        <div className="mt-1.5">
          <TimeSelect
            value={value.time}
            onChange={(next) => set("time", next)}
            labels={labels.picker}
            fallback={DEFAULT_TIME}
            invalid={missingTime}
          />
        </div>
        {missingTime ? (
          <p id={ids.timeError} className={errorClass}>
            {labels.picker.timeRequired}
          </p>
        ) : null}
        <p id={ids.timeHint} className={hintClass}>
          {labels.timeHint}
        </p>
      </fieldset>
      <div className={wide}>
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
