"use client";

import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { bucketLabel, type BucketUnit } from "@/lib/insights/periods";
import { heatGrid, hourLabel, trendOf } from "@/lib/insights/view";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../DashboardShell";
import { Panel } from "../ui/controls";

/**
 * Insights' charts, drawn by hand (SVG and Tailwind, no chart library, so the
 * dashboard stays light): number tiles with their change, bars over time,
 * ranked lists, the busy-hours grid and the funnel. Every number carries a
 * "How this is counted" note.
 */

export const count = (value: number): string => value.toLocaleString("en-IN");

/** The series' colours: fill (bars) and dot (legend), written out whole for Tailwind. */
const TONES = [
  { fill: "fill-primary", dot: "bg-primary" },
  { fill: "fill-accent", dot: "bg-accent" },
  { fill: "fill-sky-500", dot: "bg-sky-500" },
  { fill: "fill-rose-500", dot: "bg-rose-500" },
] as const;

/** "ⓘ How this is counted", opening the rule underneath. */
export function How({ text, className }: { text: string; className?: string }) {
  const { content } = useDashboard();
  return (
    <details className={cn("group text-xs text-muted", className)}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full py-1 font-medium hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        <Info className="size-3.5" aria-hidden />
        {content.insights.howCounted}
      </summary>
      <p className="mt-1.5 max-w-prose rounded-2xl bg-subtle px-3 py-2 leading-relaxed text-fg/85">{text}</p>
    </details>
  );
}

/** A card of Insights: a title, what's in it, and how it's counted underneath. */
export function Card({ title, text, how, children, className }: { title: string; text?: string; how?: string; children: ReactNode; className?: string }) {
  return (
    <Panel title={title} text={text} className={className}>
      {children}
      {how ? <How text={how} className="mt-4" /> : null}
    </Panel>
  );
}

/** The change since before: green when it went the good way, rose when not. */
export function TrendChip({ now, before, upIsGood, money }: { now: number; before: number; upIsGood: boolean; money?: (paise: number) => string }) {
  const { content } = useDashboard();
  const w = content.insights;
  const trend = trendOf(now, before);
  if (trend.tone === "none") return null;
  const good = trend.tone === "up" ? upIsGood : trend.tone === "down" ? !upIsGood : null;
  const Icon = trend.tone === "up" ? ArrowUpRight : trend.tone === "down" ? ArrowDownRight : Minus;
  const text = trend.tone === "up" ? fillTemplate(w.up, { percent: trend.percent }) : trend.tone === "down" ? fillTemplate(w.down, { percent: trend.percent }) : trend.tone === "same" ? w.same : w.fresh;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums",
          good === true && "bg-emerald-600/10 text-emerald-800 dark:text-emerald-200",
          good === false && "bg-rose-600/10 text-rose-800 dark:text-rose-200",
          good === null && "bg-subtle text-muted",
        )}
      >
        {trend.tone === "fresh" ? null : <Icon className="size-3" aria-hidden />}
        {text}
      </span>
      <span className="tabular-nums text-muted">{fillTemplate(w.before, { value: money ? money(before) : count(before) })}</span>
    </span>
  );
}

type StatProps = {
  label: string;
  value: number;
  /** The same number for the period before (no change shown without it). */
  before?: number;
  how: string;
  /** Shows the value as money (paise). */
  money?: (paise: number) => string;
  /** Shown instead of the number (a percentage, "3 days"). */
  display?: string;
  /** For problems: fewer is better. */
  upIsGood?: boolean;
  sub?: string;
};

/** One number, big, with its change since before and how it's counted. */
export function Stat({ label, value, before, how, money, display, upIsGood = true, sub }: StatProps) {
  return (
    <div className="flex flex-col gap-2 rounded-3xl border border-border/85 bg-surface p-4 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-5">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="font-display text-2xl font-semibold tabular-nums text-fg sm:text-3xl">{display ?? (money ? money(value) : count(value))}</p>
      {sub ? <p className="text-xs text-muted">{sub}</p> : null}
      {before !== undefined ? <TrendChip now={value} before={before} upIsGood={upIsGood} money={money} /> : null}
      <How text={how} className="mt-auto" />
    </div>
  );
}

/** A row of number tiles: two across on phones, up to four on laptops. */
export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{children}</div>;
}

type SeriesProps = {
  /** What it shows, for screen readers. */
  title: string;
  labels: readonly string[];
  rows: readonly { bucket: string; values: number[] }[];
  unit: BucketUnit;
  /** Series drawn below the line (refunds). */
  below?: readonly number[];
  format?: (value: number) => string;
};

/**
 * Bars over time, one group per day, week or month, each series side by side
 * (those in `below` hang under the line). Hovering a group shows its numbers;
 * screen readers get the same as a table.
 */
export function SeriesChart({ title, labels, rows, unit, below = [], format = count }: SeriesProps) {
  const { content } = useDashboard();
  const kinds = labels.length;
  const up = labels.map((_, index) => index).filter((index) => !below.includes(index));
  const top = Math.max(0, ...rows.flatMap((row) => up.map((index) => row.values[index] ?? 0)));
  const bottom = Math.max(0, ...rows.flatMap((row) => below.map((index) => row.values[index] ?? 0)));
  const span = top + bottom || 1;
  const height = 100;
  const base = (top / span) * height;
  const width = Math.max(rows.length, 1) * 10;
  const bar = 8 / kinds;
  const empty = top === 0 && bottom === 0;
  const middle = rows[Math.floor((rows.length - 1) / 2)];

  return (
    <figure>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {labels.map((label, index) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2.5 rounded-sm", TONES[index % TONES.length]!.dot)} />
            {label}
          </span>
        ))}
      </div>
      <div className="relative">
        <span className="absolute -top-0.5 left-0 text-[10px] tabular-nums text-muted">{empty ? null : format(top)}</span>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={title} className="h-40 w-full overflow-visible sm:h-48">
          <line x1={0} x2={width} y1={0} y2={0} className="stroke-border" strokeWidth={0.5} vectorEffect="non-scaling-stroke" strokeDasharray="3 3" />
          <line x1={0} x2={width} y1={base} y2={base} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {rows.map((row, at) => (
            <g key={row.bucket} className="group">
              <title>{`${bucketLabel(row.bucket, unit)}: ${labels.map((label, index) => `${label} ${format(row.values[index] ?? 0)}`).join(", ")}`}</title>
              <rect x={at * 10} y={0} width={10} height={height} className="fill-transparent group-hover:fill-fg/5" />
              {row.values.map((value, index) => {
                if (value <= 0) return null;
                const size = (value / span) * height;
                const hangs = below.includes(index);
                return (
                  <rect
                    key={labels[index]}
                    x={at * 10 + 1 + index * bar}
                    y={hangs ? base : base - size}
                    width={Math.max(bar - 0.4, 0.6)}
                    height={Math.max(size, 0.8)}
                    rx={0.6}
                    className={TONES[index % TONES.length]!.fill}
                  />
                );
              })}
            </g>
          ))}
        </svg>
        {empty ? <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">{content.insights.nothing}</p> : null}
      </div>
      {rows.length > 0 ? (
        <div className="mt-2 flex justify-between text-[11px] tabular-nums text-muted">
          <span>{bucketLabel(rows[0]!.bucket, unit)}</span>
          {rows.length > 2 && middle ? <span>{bucketLabel(middle.bucket, unit)}</span> : null}
          {rows.length > 1 ? <span>{bucketLabel(rows.at(-1)!.bucket, unit)}</span> : null}
        </div>
      ) : null}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{content.insights.period}</th>
            {labels.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.bucket}>
              <th scope="row">{bucketLabel(row.bucket, unit)}</th>
              {row.values.map((value, index) => (
                <td key={labels[index]}>{format(value)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export type BarItem = { key: string; label: ReactNode; value: number; note?: ReactNode };

/** A ranked list with a bar under each label, longest first as given. */
export function BarList({ items, format = count, empty }: { items: readonly BarItem[]; format?: (value: number) => string; empty?: string }) {
  const { content } = useDashboard();
  const max = Math.max(0, ...items.map((item) => item.value));
  if (items.length === 0 || max === 0) return <p className="text-sm text-muted">{empty ?? content.insights.nothing}</p>;
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-fg">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-fg">{format(item.value)}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max((item.value / max) * 100, 2)}%` }} />
          </div>
          {item.note ? <p className="mt-1 text-xs text-muted">{item.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Small labelled numbers in a row (a card's facts). */
export function Facts({ items }: { items: readonly { key: string; label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.key} className="rounded-2xl bg-subtle px-3 py-2.5">
          <dt className="text-xs text-muted">{item.label}</dt>
          <dd className="mt-0.5 font-display text-xl font-semibold tabular-nums text-fg">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const LEVELS = ["bg-subtle", "bg-primary/20", "bg-primary/40", "bg-primary/70", "bg-primary"] as const;

/** Sessions by weekday and starting hour: darker is busier. Scrolls sideways on phones. */
export function Heatmap({ cells }: { cells: readonly { day: number; hour: number; count: number }[] }) {
  const { content } = useDashboard();
  const days = content.insights.bookings.days;
  const grid = heatGrid(cells);
  if (grid.max === 0) return <p className="text-sm text-muted">{content.insights.nothing}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-[10px] text-muted">
        <thead>
          <tr>
            <td />
            {grid.hours.map((hour) => (
              <th key={hour} scope="col" className="min-w-7 font-normal tabular-nums">
                {hour % 2 === 0 ? hourLabel(hour) : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row, index) => (
            <tr key={index}>
              <th scope="row" className="pr-1 text-left font-medium">
                {days[String(index + 1) as keyof typeof days]}
              </th>
              {row.map((cell) => (
                <td key={cell.hour} title={`${days[String(index + 1) as keyof typeof days]} ${hourLabel(cell.hour)}: ${cell.count}`} className={cn("h-6 rounded-md", LEVELS[cell.level])}>
                  <span className="sr-only">{cell.count}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Steps narrowing down: each bar against the first, with the share kept from the step before. */
export function Funnel({ steps }: { steps: readonly { key: string; label: string; value: number }[] }) {
  const { content } = useDashboard();
  const first = Math.max(0, ...steps.map((step) => step.value));
  return (
    <ol className="space-y-2.5">
      {steps.map((step, index) => {
        const before = index > 0 ? steps[index - 1]!.value : null;
        const share = before && before > 0 ? Math.round((step.value / before) * 100) : null;
        return (
          <li key={step.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-fg">{step.label}</span>
              <span className="flex items-baseline gap-2">
                {share !== null ? <span className="text-xs tabular-nums text-muted">{fillTemplate(content.insights.overview.stepOf, { percent: share })}</span> : null}
                <span className="font-semibold tabular-nums text-fg">{count(step.value)}</span>
              </span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-subtle">
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-primary/70" style={{ width: `${first > 0 ? Math.max((step.value / first) * 100, step.value > 0 ? 2 : 0) : 0}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
