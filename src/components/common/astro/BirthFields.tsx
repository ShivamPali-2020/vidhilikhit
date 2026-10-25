"use client";

import { useId } from "react";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, GeoPlace, UiDictionary } from "@/types";
import { fieldClass, hintClass, labelClass } from "../form/styles";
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
  /** Show the "choose a place" error (after a submit attempt). */
  showErrors?: boolean;
  /** Ask for a name (left out in the Quick Kundli card to keep it short). */
  withName?: boolean;
  /** Fields side by side on wider screens. */
  compact?: boolean;
};

/**
 * Name, date, time and place of birth — shared by every tool. Uses the
 * browser's own date and time pickers, which are easiest on phones.
 */
export function BirthFields({ value, onChange, labels, showErrors, withName = true, compact }: BirthFieldsProps) {
  const ids = { name: useId(), date: useId(), time: useId(), place: useId(), timeHint: useId() };
  const set = <K extends keyof BirthDraft>(key: K, next: BirthDraft[K]) => onChange({ ...value, [key]: next });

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
        <input
          id={ids.date}
          type="date"
          required
          min="1800-01-01"
          max="2100-12-31"
          value={value.date}
          onChange={(event) => set("date", event.target.value)}
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={ids.time} className={labelClass}>
          {labels.time}
        </label>
        <input
          id={ids.time}
          type="time"
          required
          value={value.time}
          onChange={(event) => set("time", event.target.value)}
          aria-describedby={compact ? undefined : ids.timeHint}
          className={fieldClass}
        />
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
