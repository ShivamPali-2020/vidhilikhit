import type { PlanLine, PlanSnapshot, PlanValidity, PlanWords } from "../../types/subscription.ts";

/**
 * Subscription plans (docs/subscriptions/SKILL.md): the rules for a plan's
 * words, lines and validity, its Worth, and when a subscription ends. Pure
 * and self-contained (relative imports only), so the dashboard, the website
 * and the backend all agree.
 */

/** What a plan may hold. */
export const PLAN_LIMITS = {
  name: 80,
  description: 400,
  ribbon: 20,
  maxLines: 12,
  maxServicesPerLine: 12,
  maxCredits: 100,
  maxDays: 1000,
  maxMonths: 36,
  maxPricePaise: 100_000_000,
} as const;

const LINE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const whole = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** Words cleaned: English required (null without it), Hindi and Marathi kept when given. */
export const cleanPlanWords = (raw: unknown, max: number): PlanWords | null => {
  if (!isObject(raw) || typeof raw.en !== "string" || !raw.en.trim()) return null;
  const words: PlanWords = { en: raw.en.trim().slice(0, max) };
  for (const locale of ["hi", "mr"] as const) {
    const value = raw[locale];
    if (typeof value === "string" && value.trim()) words[locale] = value.trim().slice(0, max);
  }
  return words;
};

/** Words in one language, English where that one is empty. */
export const planWordsIn = (words: PlanWords | null | undefined, locale: string): string => {
  if (!words) return "";
  const own = locale === "hi" || locale === "mr" ? words[locale]?.trim() : undefined;
  return own || words.en.trim();
};

/**
 * A plan's lines with anything that doesn't make sense left out: unique ids,
 * one to twelve consultations each (known ones only, when `known` is given),
 * 1 to 100 credits, at most twelve lines.
 */
export const cleanPlanLines = (raw: unknown, known?: ReadonlySet<string>): PlanLine[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const lines: PlanLine[] = [];
  for (const item of raw) {
    if (lines.length >= PLAN_LIMITS.maxLines) break;
    if (!isObject(item) || typeof item.id !== "string" || !LINE_ID.test(item.id) || seen.has(item.id)) continue;
    if (!whole(item.credits, 1, PLAN_LIMITS.maxCredits) || !Array.isArray(item.services)) continue;
    const services = [...new Set(item.services.filter((slug): slug is string => typeof slug === "string" && slug.length <= 80 && SLUG.test(slug) && (!known || known.has(slug))))].slice(
      0,
      PLAN_LIMITS.maxServicesPerLine,
    );
    if (services.length === 0) continue;
    seen.add(item.id);
    lines.push({ id: item.id, services, credits: item.credits });
  }
  return lines;
};

/** A validity that makes sense, or null. */
export const cleanValidity = (raw: unknown): PlanValidity | null => {
  if (!isObject(raw)) return null;
  if (raw.unit === "months" && whole(raw.count, 1, PLAN_LIMITS.maxMonths)) return { count: raw.count, unit: "months" };
  if (raw.unit === "days" && whole(raw.count, 1, PLAN_LIMITS.maxDays)) return { count: raw.count, unit: "days" };
  return null;
};

/** A subscription's copy of its plan, read back (null when it isn't one). */
export const cleanSnapshot = (raw: unknown): PlanSnapshot | null => {
  if (!isObject(raw)) return null;
  const name = cleanPlanWords(raw.name, PLAN_LIMITS.name);
  const validity = cleanValidity(raw.validity);
  const lines = cleanPlanLines(raw.lines);
  if (!name || !validity || lines.length === 0) return null;
  const snapshot: PlanSnapshot = { name, lines, validity };
  const description = cleanPlanWords(raw.description, PLAN_LIMITS.description);
  if (description) snapshot.description = description;
  const ribbon = cleanPlanWords(raw.ribbon, PLAN_LIMITS.ribbon);
  if (ribbon) snapshot.ribbon = ribbon;
  return snapshot;
};

/** How many consultations a plan holds in all. */
export const totalCredits = (lines: readonly PlanLine[]): number => lines.reduce((sum, line) => sum + line.credits, 0);

/**
 * What a plan's credits are worth at today's prices: each line's credits at
 * its consultation's price; a pool at its cheapest consultation's, so the
 * Worth is never more than it could really cost. Unknown consultations count
 * nothing; null when nothing can be priced.
 */
export const planWorthPaise = (lines: readonly PlanLine[], prices: ReadonlyMap<string, number>): number | null => {
  let worth = 0;
  let priced = false;
  for (const line of lines) {
    const known = line.services.map((slug) => prices.get(slug)).filter((price): price is number => typeof price === "number");
    if (known.length === 0) continue;
    priced = true;
    worth += Math.min(...known) * line.credits;
  }
  return priced ? worth : null;
};

/**
 * The Worth to show for a plan: Siddhesh's typed override when he set one,
 * otherwise the suggestion from today's prices (`planWorthPaise`). Display only
 * - it never changes what a client pays.
 */
export const planWorth = (override: number | null | undefined, lines: readonly PlanLine[], prices: ReadonlyMap<string, number>): number | null =>
  typeof override === "number" ? override : planWorthPaise(lines, prices);

const IST_OFFSET = 330 * 60_000;
const DAY = 86_400_000;

/** Midnight in India at the start of an Indian date ("2026-11-12"), as an instant. */
export const istMidnight = (date: string): number => Date.parse(`${date}T00:00:00Z`) - IST_OFFSET;

/** An instant's Indian date ("2026-11-12"). */
export const istDate = (instant: number): string => new Date(instant + IST_OFFSET).toISOString().slice(0, 10);

/**
 * When a subscription starting on an Indian date ends: at midnight India time
 * after its last day. Months keep the day of the month (12 May + 6 months →
 * 12 November; 31 August + 6 months → 28 or 29 February, the month's last day).
 */
export const planEndsAt = (startDate: string, validity: PlanValidity): number => {
  const start = istMidnight(startDate);
  if (validity.unit === "days") return start + validity.count * DAY;
  const [year, month, day] = startDate.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + validity.count, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const end = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
  return istMidnight(end);
};

/** The last day a subscription can be used on (the Indian date before it ends). */
export const lastDayOf = (endsAt: string | number): string => istDate((typeof endsAt === "number" ? endsAt : Date.parse(endsAt)) - 1);
