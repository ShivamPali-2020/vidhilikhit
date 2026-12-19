import { siteConfig } from "@/config/site.config";
import type { BirthDetails, Locale, MilanResult, PdfTool, UiDictionary } from "@/types";
import { whatsappHref } from "./booking";
import { fillTemplate, formatLongDate } from "./format";

/**
 * The free tools' "Ask Siddhesh" nudges (docs/sections/kundli-tool/SKILL.md →
 * Nudges): the WhatsApp message each one opens, written from the visitor's
 * own result and birth details, in the page's language. Nothing here is
 * sent anywhere: the visitor sees the message in WhatsApp and sends it
 * themselves. Pure, so it's tested.
 */

type AskWords = UiDictionary["tools"]["ask"];

/** "Asha, 15 August 1990, 10:00, Pune, Maharashtra, India" (no name: from the date). */
export const birthDetailsText = (birth: BirthDetails, locale: Locale): string =>
  [birth.name.trim(), formatLongDate(birth.date, locale), birth.time, birth.place.name].filter(Boolean).join(", ");

/** A message's lines: what it asks, then one "Birth details: …" line per person. */
export const askMessage = (words: AskWords, ask: string, births: BirthDetails[], locale: Locale): string =>
  [ask, ...births.map((birth) => fillTemplate(words.birth, { details: birthDetailsText(birth, locale) }))].join("\n");

/** Which Milan nudge a score gets: a low one points to cancellations, an average one asks what it means, a good one asks for both full charts. */
export const milanAskLabel = (words: AskWords, result: Pick<MilanResult, "verdict" | "total">): string => {
  const template = result.verdict === "low" ? words.milan.low : result.verdict === "average" ? words.milan.average : words.milan.good;
  return fillTemplate(template, { score: formatScore(result.total) });
};

/** A guna total as people say it: 24.5 stays, 24.0 becomes 24. */
export const formatScore = (total: number): string => (Number.isInteger(total) ? String(total) : total.toFixed(1));

/** The consultation a tool's card links to (`/services/<slug>/`), or null when it links elsewhere. */
export const serviceSlugOf = (href: string): string | null => /^\/services\/([a-z0-9-]+)\/$/.exec(href)?.[1] ?? null;

/**
 * What the last page of a tool's PDF carries: a WhatsApp link for its QR and
 * the line under it. The QR's message is short and in Latin letters in every
 * language (Devanagari takes nine bytes a letter in a link, which would make
 * the printed code too dense to scan), and ends with the website code when
 * this browser has one, so a booking made from the PDF joins its visits.
 */
export const pdfAsk = (labels: UiDictionary["tools"]["pdf"], tool: PdfTool, ref: string | null) => {
  const message = fillTemplate(labels.askMessage, { tool: labels.askTools[tool] });
  return {
    href: whatsappHref(ref ? `${message}\n${fillTemplate(labels.askRef, { ref })}` : message),
    line: fillTemplate(labels.ask, { phone: siteConfig.contact.phoneDisplay }),
  };
};

/**
 * The corner nudge card's memory on this device (`localStorage` →
 * `vl-nudge`), kept apart for each card: one per tool ("kundli", "milan",
 * "manglik", "panchang") and one per rashi on the Rashifal pages
 * ("rashifal:tula"), each with when it last slid up and until when it stays
 * away.
 */
export type NudgeSeen = { shown?: number; quietUntil?: number };
export type NudgeMemory = Record<string, NudgeSeen>;

const DAY_MS = 86_400_000;
/** Each card at most once a day. */
export const NUDGE_EVERY_MS = DAY_MS;
/** After ✕: that card stays away for 3 days. */
export const NUDGE_CLOSED_MS = 3 * DAY_MS;
/** After tapping Ask or Book: that card stays away for 30 days. */
export const NUDGE_TAPPED_MS = 30 * DAY_MS;
/** A tool's card waits this long after the result (and for the visitor to scroll past it). */
export const NUDGE_DELAY_MS = 20_000;

/** Which card a page shows: the tool's, or on a Rashifal page that rashi's. */
export const nudgeKey = (tool: string, rashi?: string): string => (rashi ? `${tool}:${rashi}` : tool);

const numberOr = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

/** The memory from what was stored, ignoring anything unreadable (and the old single-card form). */
export const readNudgeMemory = (raw: string | null): NudgeMemory => {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const memory: NudgeMemory = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (!entry || typeof entry !== "object") continue;
      const { shown, quietUntil } = entry as Record<string, unknown>;
      const seen: NudgeSeen = {};
      if (numberOr(shown) !== undefined) seen.shown = numberOr(shown);
      if (numberOr(quietUntil) !== undefined) seen.quietUntil = numberOr(quietUntil);
      if (seen.shown !== undefined || seen.quietUntil !== undefined) memory[key] = seen;
    }
    return memory;
  } catch {
    return {};
  }
};

/** Whether a card may slide up now: not in its quiet spell, and not shown in the last day. Other cards don't count. */
export const canShowNudge = (memory: NudgeMemory, key: string, now: number): boolean => {
  const seen = memory[key];
  if (!seen) return true;
  return !(seen.quietUntil !== undefined && now < seen.quietUntil) && !(seen.shown !== undefined && now - seen.shown < NUDGE_EVERY_MS);
};

/** The memory after a card slid up (`shown`), was closed (3 days away), or had Ask or Book tapped (30 days away). */
export const nudgeAfter = (memory: NudgeMemory, key: string, what: "shown" | "closed" | "tapped", now: number): NudgeMemory => {
  const seen = memory[key] ?? {};
  const next: NudgeSeen =
    what === "shown" ? { ...seen, shown: now } : { ...seen, quietUntil: Math.max(seen.quietUntil ?? 0, now + (what === "closed" ? NUDGE_CLOSED_MS : NUDGE_TAPPED_MS)) };
  return { ...memory, [key]: next };
};
