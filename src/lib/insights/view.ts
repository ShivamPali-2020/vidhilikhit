import { change } from "./periods";
import type { CountMap, Keyed } from "@/types";

/**
 * How the Insights page lays its numbers out (docs/dashboard/SKILL.md →
 * Insights): series with every bucket (empty ones as zero), ranked lists with
 * "other" last, the change since before, and the busy-hours grid. Pure, so
 * it's tested; the database does the adding up.
 */

/** A series with one row per bucket, in order: buckets the database didn't return (nothing in them) are zeros. */
export const fillSeries = <K extends string>(rows: readonly ({ bucket: string } & Record<K, number>)[], buckets: readonly string[], keys: readonly K[]) => {
  const byBucket = new Map(rows.map((row) => [row.bucket.slice(0, 10), row]));
  return buckets.map((bucket) => {
    const row = byBucket.get(bucket);
    return { bucket, values: keys.map((key) => (row ? Number(row[key]) || 0 : 0)) };
  });
};

/** A `{ key: count }` map as a list, biggest first, at most `limit` (the rest folded into "other", which stays last). */
export const rankCounts = (map: CountMap | null | undefined, limit = 8): Keyed[] => {
  const entries = Object.entries(map ?? {})
    .filter(([, count]) => Number(count) > 0)
    .map(([key, count]) => ({ key, count: Number(count) }));
  let other = entries.find((entry) => entry.key === "other")?.count ?? 0;
  const ranked = entries.filter((entry) => entry.key !== "other").sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const kept = ranked.slice(0, limit);
  for (const entry of ranked.slice(limit)) other += entry.count;
  return other > 0 ? [...kept, { key: "other", count: other }] : kept;
};

export type Trend = { tone: "up" | "down" | "same" | "fresh" | "none"; percent: number };

/** How a number moved since before: up or down by a whole percentage, the same, new (nothing before), or nothing either time. */
export const trendOf = (now: number, before: number): Trend => {
  if (now === 0 && before === 0) return { tone: "none", percent: 0 };
  const percent = change(now, before);
  if (percent === null) return { tone: "fresh", percent: 0 };
  if (percent === 0) return { tone: "same", percent: 0 };
  return { tone: percent > 0 ? "up" : "down", percent: Math.abs(percent) };
};

/** A share as a whole percentage (0 when there's nothing to share). */
export const percentOf = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/**
 * The busy-hours grid: seven rows (Monday first) of the hours worth showing
 * (8 am to 9 pm, stretched to any hour that had a session), each cell 0–4 for
 * how busy it was against the busiest.
 */
export const heatGrid = (cells: readonly { day: number; hour: number; count: number }[]) => {
  const used = cells.filter((cell) => cell.count > 0);
  const first = Math.min(8, ...used.map((cell) => cell.hour));
  const last = Math.max(21, ...used.map((cell) => cell.hour));
  const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  const max = Math.max(0, ...used.map((cell) => cell.count));
  const count = (day: number, hour: number) => used.find((cell) => cell.day === day && cell.hour === hour)?.count ?? 0;
  const rows = [1, 2, 3, 4, 5, 6, 7].map((day) =>
    hours.map((hour) => {
      const value = count(day, hour);
      return { hour, count: value, level: value === 0 || max === 0 ? 0 : Math.max(1, Math.ceil((value / max) * 4)) };
    }),
  );
  return { hours, rows, max };
};

/** "9 am", "12 pm", "6 pm". */
export const hourLabel = (hour: number): string => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "am" : "pm"}`;

/** A wa.me chat link with a message, from a phone typed any way (Indian numbers without a country code get 91). */
export const whatsappLink = (phone: string | null | undefined, text: string): string | null => {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, "");
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
};
