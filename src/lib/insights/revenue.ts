import type { RevenueDay, RevenueInsights } from "@/types";
import { barStyle, categoryAxis, ghostLine, tooltipHtml, valueAxis, type ChartOption, type TooltipRow } from "./chart-options";
import { compactMoney, type ChartTheme } from "./chart-theme";
import type { BucketUnit } from "./periods";
import type { Sentence } from "./pulse";

/**
 * Insights → Revenue (docs/dashboard/SKILL.md → Insights → Revenue): the
 * race (this period's running total against the period before's, day by
 * day), each day's money in parts with refunds hanging below, the waterfall
 * from full price to net, and the takeaway. Money is in paise. Pure, so
 * it's tested.
 */

/** The parts' fixed series colours: online violet, direct green, plans gold, refunds red. */
export const PART_SLOTS = { online: 0, direct: 3, plans: 1, refunds: 7 } as const;
export type MoneyPart = keyof typeof PART_SLOTS;
export const PARTS: readonly MoneyPart[] = ["online", "direct", "plans", "refunds"];

/** A day's net: money in less refunds. */
export const netOf = (day: Omit<RevenueDay, "day">): number => day.online + day.direct + day.plans - day.refunds;

/** The running total after each day of `dayList` (India dates), from the days that had money. */
export const runningNet = (days: readonly RevenueDay[], dayList: readonly string[]): number[] => {
  const by = new Map(days.map((day) => [day.day, netOf(day)]));
  let total = 0;
  return dayList.map((day) => (total += by.get(day) ?? 0));
};

export type RaceStatus = { key: "ahead" | "behind" | "level"; gap: number };

/**
 * Where this period stands against the period before on the same day (its
 * last day so far): ahead or behind by how much, or level. Null when neither
 * had any money, or there was no period before to race.
 */
export const raceStatus = (now: readonly number[], before: readonly number[] | null): RaceStatus | null => {
  if (!before || before.length === 0 || now.length === 0) return null;
  const mine = now.at(-1)!;
  const theirs = before[Math.min(now.length, before.length) - 1]!;
  if (mine === 0 && theirs === 0) return null;
  const gap = mine - theirs;
  return { key: gap > 0 ? "ahead" : gap < 0 ? "behind" : "level", gap: Math.abs(gap) };
};

/** The race in words: "₹4,200 ahead of the period before on this day." (`money` formats paise). */
export const revenueTakeaway = (status: RaceStatus | null, money: (paise: number) => string): Sentence | null =>
  status ? { key: status.key, values: { money: money(status.gap) } } : null;

/** The bucket (India date) a day falls in: itself, its week's Monday, or its month's first. */
export const bucketOfDay = (day: string, unit: BucketUnit): string => {
  if (unit === "day") return day;
  if (unit === "month") return `${day.slice(0, 7)}-01`;
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
};

/** Each bucket's money in parts, in order (zero where none). */
export const bucketParts = (days: readonly RevenueDay[], buckets: readonly string[], unit: BucketUnit): RevenueDay[] => {
  const by = new Map(buckets.map((bucket) => [bucket, { day: bucket, online: 0, direct: 0, plans: 0, refunds: 0 }]));
  for (const day of days) {
    const into = by.get(bucketOfDay(day.day, unit));
    if (!into) continue;
    for (const part of PARTS) into[part] += day[part];
  }
  return buckets.map((bucket) => by.get(bucket)!);
};

export type WaterfallStep = {
  key: "full" | "offers" | "gateways" | "refunds" | "net";
  /** Paise: totals positive, what was taken off negative. */
  value: number;
  /** Where its bar starts and how wide it is, as % of the widest total. */
  start: number;
  width: number;
  total: boolean;
};

/**
 * Full price → our offers → gateways' own offers → refunds → net, as bars
 * that each start where the one above left off. Steps that took nothing off
 * are left out. Null when there was no money.
 */
export const waterfallSteps = (fall: RevenueInsights["waterfall"]): WaterfallStep[] | null => {
  const top = Math.max(fall.full, fall.net, 0);
  if (top === 0) return null;
  const at = (paise: number) => (paise / top) * 100;
  const steps: WaterfallStep[] = [{ key: "full", value: fall.full, start: 0, width: at(fall.full), total: true }];
  let level = fall.full;
  for (const key of ["offers", "gateways", "refunds"] as const) {
    const off = fall[key];
    if (off <= 0) continue;
    level -= off;
    steps.push({ key, value: -off, start: at(Math.max(level, 0)), width: at(off), total: false });
  }
  steps.push({ key: "net", value: fall.net, start: 0, width: at(Math.max(fall.net, 0)), total: true });
  return steps;
};

type DailyWords = Record<MoneyPart, string> & { before: string; money: (paise: number) => string };

/**
 * Each day (or week, month): online, direct and plans stacked up, refunds
 * hanging below zero, and the period before's net as a dotted ghost line.
 */
export const dailyOption = (theme: ChartTheme, labels: readonly string[], rows: readonly RevenueDay[], beforeNet: readonly (number | null)[] | null, words: DailyWords): ChartOption => {
  const color = (part: MoneyPart) => theme.series[PART_SLOTS[part]]!;
  return {
    grid: { top: 18 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { color: theme.subtle, opacity: 0.6 } },
      formatter: (raw: unknown) => {
        const at = (raw as { dataIndex: number }[])[0]?.dataIndex ?? 0;
        const row = rows[at]!;
        const lines: TooltipRow[] = PARTS.filter((part) => row[part] !== 0).map((part) => ({
          color: color(part),
          label: words[part],
          value: words.money(part === "refunds" ? -row[part] : row[part]),
        }));
        const ghost = beforeNet?.[at];
        if (ghost !== undefined && ghost !== null) lines.push({ color: theme.muted, label: words.before, value: words.money(ghost), dashed: true });
        return tooltipHtml(theme, labels[at] ?? "", lines);
      },
    },
    xAxis: categoryAxis(theme, labels),
    yAxis: valueAxis(theme, compactMoney),
    series: [
      ...(["online", "direct", "plans"] as const).map((part) => ({
        type: "bar" as const,
        name: words[part],
        stack: "in",
        data: rows.map((row) => row[part]),
        ...barStyle(theme, color(part), { stacked: true }),
      })),
      { type: "bar" as const, name: words.refunds, stack: "in", data: rows.map((row) => -row.refunds), ...barStyle(theme, color("refunds"), { below: true }) },
      ...(beforeNet ? [ghostLine(theme, words.before, beforeNet)] : []),
    ],
  };
};
