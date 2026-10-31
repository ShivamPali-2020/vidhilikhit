import type { LifeArea, RashifalPeriod, RashifalReading, RashifalTemplates } from "@/types";

/**
 * The dashboard's editor for the Rashifal text library (`rashifal:<lang>`
 * documents over `src/content/<lang>/rashifal.json`): which texts it shows in
 * which group, what each must keep, and where a text shows in the readings.
 * Pure: the engine is passed in, so tests can run it in Node.
 */

/** Where one text sits in the library: `["weekly", "bestDays"]`, or a list of wordings like `["daily", "moon", 4]`. */
export type WordPath = readonly (string | number)[];

/** One entry of the editor: a single text, or wordings of which each reading picks one. */
export type WordField = { path: WordPath; variants: boolean };

export type WordGroupKey = "areas" | "moon" | "nakshatra" | "days" | "week" | "sun" | "jupiter" | "saturn" | "rahu" | "events";

export type WordGroup = { key: WordGroupKey; fields: readonly WordField[]; periods: readonly RashifalPeriod[] };

const AREAS: readonly LifeArea[] = ["love", "career", "health", "money"];
const BANDS = ["high", "mid", "low"] as const;
const PERIODS: readonly RashifalPeriod[] = ["today", "tomorrow", "weekly", "monthly"];
const count = (length: number) => Array.from({ length }, (_, index) => index);
const one = (...path: WordPath): WordField => ({ path, variants: false });
const houses = (...path: WordPath): WordField[] => count(12).map((house) => one(...path, house));

/** Every editable text, grouped as the editor shows them, with the readings each group is used in. */
export const WORD_GROUPS: readonly WordGroup[] = [
  {
    key: "areas",
    fields: AREAS.flatMap((area) => BANDS.map((band) => ({ path: ["areas", area, band], variants: true }))),
    periods: ["today", "tomorrow", "weekly", "monthly"],
  },
  { key: "moon", fields: count(12).map((house) => ({ path: ["daily", "moon", house], variants: true })), periods: ["today", "tomorrow"] },
  { key: "nakshatra", fields: [one("daily", "nakshatraIntro"), ...count(27).map((index) => one("daily", "nakshatraNotes", index))], periods: ["today", "tomorrow"] },
  { key: "days", fields: count(7).map((day) => one("daily", "dayTips", day)), periods: ["today", "tomorrow"] },
  { key: "week", fields: [...houses("weekly", "opening"), one("weekly", "bestDays"), one("weekly", "carefulDays"), one("weekly", "quiet")], periods: ["weekly"] },
  { key: "sun", fields: [...houses("monthly", "sun"), one("monthly", "sunShift")], periods: ["monthly"] },
  { key: "jupiter", fields: houses("monthly", "jupiter"), periods: ["monthly"] },
  { key: "saturn", fields: houses("monthly", "saturn"), periods: ["monthly"] },
  { key: "rahu", fields: houses("monthly", "rahu"), periods: ["monthly"] },
  { key: "events", fields: [one("events", "ingress"), one("events", "retrograde"), one("events", "direct")], periods: ["weekly", "monthly"] },
];

/** Wordings a list may hold (the generator needs two so the text doesn't repeat day after day). */
export const MIN_VARIANTS = 2;
export const MAX_VARIANTS = 6;
/** Longest single text. */
export const MAX_WORDS = 600;

/** "daily.moon.4" (with a wording's index when it is one of a list). */
export const wordKey = (path: WordPath, variant?: number): string => [...path, ...(variant === undefined ? [] : [variant])].join(".");

/** The value at a path. */
export const getAt = (value: unknown, path: WordPath): unknown =>
  path.reduce<unknown>((node, key) => (node !== null && typeof node === "object" ? (node as Record<string | number, unknown>)[key] : undefined), value);

/** A copy with the value at a path replaced (only the objects and lists along the path are copied). */
export const setAt = <T>(value: T, path: WordPath, next: unknown): T => {
  const [head, ...rest] = path;
  if (head === undefined) return next as T;
  if (Array.isArray(value)) {
    const copy: unknown[] = [...value];
    copy[head as number] = setAt(copy[head as number], rest, next);
    return copy as T;
  }
  const record = value as Record<string, unknown>;
  return { ...record, [head]: setAt(record[head as string], rest, next) } as T;
};

/** `{placeholders}` in a text, each once, in order. */
export const placeholdersOf = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? ""))];

export type WordProblem =
  | { kind: "empty" }
  | { kind: "long" }
  /** Placeholders the text must keep. */
  | { kind: "missing"; names: string[] }
  /** Placeholders the reading can't fill (a typo, usually). */
  | { kind: "unknown"; names: string[] };

/** What's wrong with one text, given the placeholders its original has. */
export const wordProblem = (text: string, required: readonly string[]): WordProblem | null => {
  if (!text.trim()) return { kind: "empty" };
  if (text.length > MAX_WORDS) return { kind: "long" };
  const used = placeholdersOf(text);
  const missing = required.filter((name) => !used.includes(name));
  if (missing.length > 0) return { kind: "missing", names: missing };
  const unknown = used.filter((name) => !required.includes(name));
  return unknown.length > 0 ? { kind: "unknown", names: unknown } : null;
};

/** The texts of a field: its wordings, or the one text. */
export const textsOf = (templates: RashifalTemplates, field: WordField): string[] => {
  const value = getAt(templates, field.path);
  return Array.isArray(value) ? value.map(String) : [String(value ?? "")];
};

/** Every problem in a library, by `wordKey` (the seed tells which placeholders each text keeps). */
export const wordProblems = (templates: RashifalTemplates, seed: RashifalTemplates): Map<string, WordProblem> => {
  const problems = new Map<string, WordProblem>();
  for (const group of WORD_GROUPS) {
    for (const field of group.fields) {
      const required = field.variants ? [] : placeholdersOf(String(getAt(seed, field.path) ?? ""));
      textsOf(templates, field).forEach((text, index) => {
        const problem = wordProblem(text, required);
        if (problem) problems.set(wordKey(field.path, field.variants ? index : undefined), problem);
      });
    }
  }
  return problems;
};

/** Marks a text so its sentence can be found in a finished reading (an invisible character, stripped for display). */
export const MARK = "⁣";

/** The library with one text marked. */
export const markText = (templates: RashifalTemplates, path: WordPath, variant?: number): RashifalTemplates => {
  const full = variant === undefined ? path : [...path, variant];
  return setAt(templates, full, `${MARK}${String(getAt(templates, full) ?? "")}`);
};

/** Where a marked text shows: a paragraph or a life area's line of one rashi's reading. */
export type WordSpot = { period: RashifalPeriod; rashi: number; reading: RashifalReading; paragraph: number | null; area: LifeArea | null };

/** A reading without marks. */
export const unmarked = (reading: RashifalReading): RashifalReading => ({
  ...reading,
  paragraphs: reading.paragraphs.map((paragraph) => paragraph.replaceAll(MARK, "")),
  areas: Object.fromEntries(AREAS.map((area) => [area, { ...reading.areas[area], text: reading.areas[area].text.replaceAll(MARK, "") }])) as RashifalReading["areas"],
});

/**
 * The first reading (in the group's periods first, then the rest; Mesh to
 * Meen) whose words include the marked text, or null when it doesn't show in
 * any of them (a wording picked on other days, a nakshatra not in the sky).
 */
export const locateText = (
  marked: RashifalTemplates,
  compose: (period: RashifalPeriod, rashi: number, templates: RashifalTemplates) => RashifalReading,
  preferred: readonly RashifalPeriod[] = [],
): WordSpot | null => {
  const order = [...preferred, ...PERIODS.filter((period) => !preferred.includes(period))];
  for (const period of order) {
    for (let rashi = 0; rashi < 12; rashi++) {
      const reading = compose(period, rashi, marked);
      const paragraph = reading.paragraphs.findIndex((text) => text.includes(MARK));
      const area = AREAS.find((key) => reading.areas[key].text.includes(MARK)) ?? null;
      if (paragraph >= 0 || area) return { period, rashi, reading: unmarked(reading), paragraph: paragraph >= 0 ? paragraph : null, area };
    }
  }
  return null;
};

/** The group a text belongs to. */
export const groupOf = (path: WordPath): WordGroup | undefined => WORD_GROUPS.find((group) => group.fields.some((field) => wordKey(field.path) === wordKey(path)));
