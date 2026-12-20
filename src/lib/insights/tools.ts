import { rashiSlugs, type RashiSlug } from "@/config/horoscope.config";
import type { FreeToolKey, RashiPeriod, ToolCardCounts, ToolFunnel, ToolsInsights, ToolStep } from "@/types";
import { percentOf } from "./view";

/**
 * The Free tools card's rules (docs/dashboard/SKILL.md → Insights → Free
 * tools): each tool's steps with their shares, Rashifal's most read signs,
 * and one takeaway in plain words. Pure, so it's tested.
 */

/** The tools in the card's order (the same as `FREE_TOOLS` and SQL `free_tools()`). */
export const TOOL_ORDER: readonly FreeToolKey[] = ["kundli", "milan", "manglik", "panchang", "rashifal"];

/** Rashifal's periods in its own tab order. */
export const RASHI_PERIODS: readonly RashiPeriod[] = ["today", "tomorrow", "weekly", "monthly"];

/** A tool's steps: Rashifal has no PDF. `asked`: an "Ask Siddhesh" nudge tapped. */
export const toolSteps = (tool: FreeToolKey): readonly ToolStep[] => (tool === "rashifal" ? ["opened", "used", "asked", "booked"] : ["opened", "used", "pdf", "asked", "booked"]);

/** One step as the card shows it: its visitors (null: not known for older periods), its share of those who opened the tool, and the period before's share. */
export type ToolStepRow = { step: ToolStep; value: number | null; share: number; beforeShare: number | null; phase: 1 | 2 | 3 | 4 };

const PHASES: Record<ToolStep, 1 | 2 | 3 | 4> = { opened: 1, used: 2, pdf: 3, asked: 3, booked: 4 };

/** A tool's steps, each with its share of the visitors who opened it, and the period before's share when there was one. */
export const toolStepRows = (now: ToolFunnel, before: ToolFunnel | null = null): ToolStepRow[] =>
  toolSteps(now.key).map((step) => {
    const value = now[step];
    const was = before ? before[step] : null;
    return {
      step,
      value,
      share: step === "opened" ? (now.opened > 0 ? 100 : 0) : percentOf(value ?? 0, now.opened),
      beforeShare: was === null || !before || before.opened === 0 || step === "opened" ? null : percentOf(was, before.opened),
      phase: PHASES[step],
    };
  });

/**
 * A tool's corner nudge card in a line: how many saw it, and of them how many
 * asked, tapped Book and booked after (each with its share of those who saw
 * it; `booked` null for older periods). Null when nobody saw it.
 */
export const cardLine = (card: ToolCardCounts | undefined) => {
  if (!card || card.seen === 0) return null;
  const part = (value: number) => ({ value, percent: percentOf(value, card.seen) });
  return { seen: card.seen, asked: part(card.asked), book: part(card.book), booked: card.booked === null ? null : part(card.booked) };
};

/** The twelve signs in their order with their readers for a period (or all periods), the total, and the sign read most (none when nobody read one). */
export const rashiBoard = (rashis: ToolsInsights["rashis"], period: RashiPeriod | "all") => {
  const counts = new Map<RashiSlug, number>();
  for (const row of rashis) {
    const [p, rashi] = row.key.split("|") as [string, RashiSlug];
    if (!rashiSlugs.includes(rashi) || (period !== "all" && p !== period)) continue;
    counts.set(rashi, (counts.get(rashi) ?? 0) + row.visitors);
  }
  const signs = rashiSlugs.map((rashi) => ({ rashi, visitors: counts.get(rashi) ?? 0 }));
  const total = signs.reduce((sum, sign) => sum + sign.visitors, 0);
  const top = total > 0 ? signs.reduce((best, sign) => (sign.visitors > best.visitors ? sign : best)) : null;
  return { signs, total, most: Math.max(0, ...signs.map((sign) => sign.visitors)), top: top ? { rashi: top.rashi, share: percentOf(top.visitors, total) } : null };
};

/** The words a takeaway needs. */
export type ToolsWords = { names: Record<FreeToolKey, string>; booked: string; results: string };

/**
 * One line about the tools: the tool that led to the most bookings (at least
 * one), else the tool opened most (at least 5) with how many of them got a
 * result. Nothing when there's too little to say.
 */
export const toolsTakeaway = (data: Pick<ToolsInsights, "tools">, words: ToolsWords): string | null => {
  const booking = [...data.tools].filter((row) => (row.booked ?? 0) > 0).sort((a, b) => (b.booked ?? 0) - (a.booked ?? 0) || b.opened - a.opened)[0];
  if (booking) return words.booked.replace("{tool}", words.names[booking.key]).replace("{count}", String(booking.booked));
  const opened = [...data.tools].filter((row) => row.key !== "rashifal" && row.opened >= 5).sort((a, b) => b.opened - a.opened)[0];
  if (!opened) return null;
  return words.results.replace("{tool}", words.names[opened.key]).replace("{count}", String(opened.opened)).replace("{percent}", String(percentOf(opened.used, opened.opened)));
};
