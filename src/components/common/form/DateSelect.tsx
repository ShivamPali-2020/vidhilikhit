"use client";

import { useMemo, useState } from "react";
import { i18nConfig } from "@/config/i18n.config";
import type { Locale, UiDictionary } from "@/types";
import { NativeSelect } from "./NativeSelect";

type DateSelectProps = {
  /** `YYYY-MM-DD`, or "" until day, month and year are all chosen. */
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  labels: UiDictionary["tools"]["form"]["picker"];
  /** Earliest and latest years offered, from `YYYY-MM-DD` dates. */
  min?: string;
  max?: string;
  invalid?: boolean;
};

type Parts = { day: string; month: string; year: string };

const pad = (n: number | string) => String(n).padStart(2, "0");

const split = (value: string): Parts => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match
    ? { year: match[1] ?? "", month: String(Number(match[2])), day: String(Number(match[3])) }
    : { day: "", month: "", year: "" };
};

const join = ({ day, month, year }: Parts): string => (day && month && year ? `${year}-${pad(month)}-${pad(day)}` : "");

/** Days in a month (1–12); 2000 stands in for an unknown year, so 29 February stays possible. */
const daysIn = (month: string, year: string) =>
  new Date(Date.UTC(year ? Number(year) : 2000, Number(month), 0)).getUTCDate();

const monthNames = (locale: Locale) => {
  const format = new Intl.DateTimeFormat(i18nConfig.settings[locale].intl, { month: "long", timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2001, i, 15))));
};

/**
 * Date of birth as three dropdowns side by side — Day, Month, Year — always
 * on screen, no pop-up: each opens the phone's own wheel, and the empty ones
 * say what they want. Years run newest first. The day follows the month
 * (31 becomes 30 in June). The value is set once all three are chosen.
 */
export function DateSelect({ value, onChange, locale, labels, min = "1800-01-01", max = "2100-12-31", invalid }: DateSelectProps) {
  const [parts, setParts] = useState(() => split(value));
  // When the value changes from outside (saved details, a shared link, "Clear"), show it.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setParts(split(value));
  }
  const months = useMemo(() => monthNames(locale), [locale]);
  const minYear = Number(min.slice(0, 4));
  const maxYear = Number(max.slice(0, 4));
  const dayCount = parts.month ? daysIn(parts.month, parts.year) : 31;

  const update = (change: Partial<Parts>) => {
    const next = { ...parts, ...change };
    if (next.day && next.month && Number(next.day) > daysIn(next.month, next.year)) {
      next.day = String(daysIn(next.month, next.year));
    }
    const key = join(next);
    setParts(next);
    setShown(key);
    onChange(key);
  };

  // The month gets the most room; day and year keep enough for "31" and "1998".
  return (
    <div className="grid grid-cols-[minmax(3.75rem,0.75fr)_minmax(0,1.5fr)_minmax(5rem,1fr)] gap-2">
      <NativeSelect
        label={labels.day}
        placeholder={labels.day}
        value={parts.day}
        options={Array.from({ length: dayCount }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
        onChange={(day) => update({ day })}
        invalid={invalid && !parts.day}
      />
      <NativeSelect
        label={labels.month}
        placeholder={labels.month}
        value={parts.month}
        options={months.map((name, i) => ({ value: String(i + 1), label: name }))}
        onChange={(month) => update({ month })}
        invalid={invalid && !parts.month}
      />
      <NativeSelect
        label={labels.year}
        placeholder={labels.year}
        value={parts.year}
        options={Array.from({ length: maxYear - minYear + 1 }, (_, i) => {
          const year = String(maxYear - i);
          return { value: year, label: year };
        })}
        onChange={(year) => update({ year })}
        invalid={invalid && !parts.year}
      />
    </div>
  );
}
