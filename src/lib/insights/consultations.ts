import type { ConsultationRow, ConsultationsInsights } from "@/types";
import { tooltipHtml, type ChartOption } from "./chart-options";
import { heatColor, type ChartTheme } from "./chart-theme";
import type { Sentence } from "./pulse";

/**
 * Insights → Consultations (docs/dashboard/SKILL.md → Insights →
 * Consultations): each consultation's average (what it really earns over
 * its bookings that weren't free; credits count at their plan's price), the
 * busiest slot, the takeaway, and Year at a glance (a calendar of the last
 * 365 days shaded by bookings, or money for owners). Pure, so it's tested.
 */

export type ConsultationView = ConsultationRow & {
  /** Bookings that weren't free (the average's count). */
  paid: number;
  /** Paise per booking that wasn't free (owners; null for the team or with none). */
  average: number | null;
};

/** The rows with their averages, the most bookings first (then the most sessions). */
export const consultationViews = (rows: readonly ConsultationRow[]): ConsultationView[] =>
  rows
    .map((row) => {
      const paid = row.bookings - row.free;
      return { ...row, paid, average: row.paise !== null && paid > 0 ? Math.round(row.paise / paid) : null };
    })
    .sort((a, b) => b.bookings - a.bookings || b.sessions - a.sessions || a.slug.localeCompare(b.slug));

/** The fewest bookings a consultation needs for its average to be compared. */
export const AVERAGE_FLOOR = 2;
/** The fewest bookings in the period before anything is said about the most booked. */
export const TAKEAWAY_BOOKINGS = 5;

/**
 * One line under the consultations: for owners, the one earning the most per
 * booking (of those with at least 2 paid bookings, when two or more can be
 * compared); else the most booked (with at least 5 bookings in all).
 */
export const consultationsTakeaway = (views: readonly ConsultationView[], name: (slug: string) => string, money: (paise: number) => string): Sentence | null => {
  const compared = views.filter((view) => view.average !== null && view.paid >= AVERAGE_FLOOR);
  if (compared.length >= 2) {
    const best = [...compared].sort((a, b) => b.average! - a.average!)[0]!;
    return { key: "earnsMost", values: { name: name(best.slug), money: money(best.average!) } };
  }
  const total = views.reduce((sum, view) => sum + view.bookings, 0);
  if (total < TAKEAWAY_BOOKINGS || views.length === 0) return null;
  const top = views[0]!;
  return { key: "mostBooked", values: { name: name(top.slug), count: top.bookings, total } };
};

/** The busiest day and hour of sessions (the earliest of ties), or null with none. */
export const busiestSlot = (cells: ConsultationsInsights["heat"]): { day: number; hour: number; count: number } | null =>
  cells.filter((cell) => cell.count > 0).sort((a, b) => b.count - a.count || a.day - b.day || a.hour - b.hour)[0] ?? null;

export type YearMetric = "bookings" | "money";

type YearWords = { title: (day: string) => string; bookings: (count: number) => string; money: (paise: number) => string; days: readonly string[]; months: readonly string[] };

/**
 * Year at a glance: an ECharts calendar from `from` to `to` (India dates),
 * Monday first, each day shaded by its bookings (or money) against the
 * busiest day; empty days in the subtle grey, cells parted by a 2 px gap in
 * the surface colour. The tooltip names the day with both numbers.
 */
export const yearOption = (theme: ChartTheme, year: ConsultationsInsights["year"], range: { from: string; to: string }, metric: YearMetric, words: YearWords): ChartOption => {
  const value = (day: ConsultationsInsights["year"][number]) => (metric === "money" ? Math.max(day.paise ?? 0, 0) : day.bookings);
  const max = Math.max(0, ...year.map(value));
  const by = new Map(year.map((day) => [day.day, day]));
  return {
    tooltip: {
      trigger: "item",
      formatter: (raw: unknown) => {
        const day = String((raw as { value?: [string, number] }).value?.[0] ?? "");
        const found = by.get(day);
        const rows = [{ color: theme.heat, label: "", value: words.bookings(found?.bookings ?? 0) }];
        if (found?.paise !== null && found?.paise !== undefined) rows.push({ color: theme.heat, label: "", value: words.money(found.paise) });
        return tooltipHtml(theme, words.title(day), rows);
      },
    },
    // ECharts requires a heat series to have a visual map (development builds
    // throw without one). The days are shaded by their own colour above, so
    // this one is hidden and changes nothing.
    visualMap: { type: "continuous", show: false, seriesIndex: 0, min: 0, max: Math.max(max, 1), inRange: { opacity: 1 } },
    calendar: {
      range: [range.from, range.to],
      orient: "horizontal",
      top: 22,
      left: 30,
      right: 6,
      bottom: 4,
      cellSize: ["auto", 15],
      splitLine: { show: false },
      itemStyle: { color: theme.subtle, borderColor: theme.surface, borderWidth: 2 },
      dayLabel: { firstDay: 1, nameMap: [...words.days], color: theme.muted, fontSize: 10, margin: 6 },
      monthLabel: { nameMap: [...words.months], color: theme.muted, fontSize: 11, margin: 6 },
      yearLabel: { show: false },
    },
    series: [
      {
        type: "heatmap",
        coordinateSystem: "calendar",
        data: year.map((day) => ({ value: [day.day, value(day)], itemStyle: { color: heatColor(theme, value(day), max), borderColor: theme.surface, borderWidth: 2 } })),
        emphasis: { itemStyle: { borderColor: theme.fg, borderWidth: 1 } },
      },
    ],
  };
};
