import type { FreeToolKey, PersonJourney, PersonVisit } from "@/types";
import { rashiOfPath } from "./journey";

/**
 * A person's journey as the side sheet tells it (docs/dashboard/SKILL.md →
 * Insights → A person's journey): each visit's pages in order with the time
 * spent on each and the steps taken there, the gap between visits, and what
 * they did overall. Pure, so it's tested.
 */

/** A step's kind, for its colour: booking, paying, booked, a free tool, a chat or call, an offer code. */
export type StepPhase = "book" | "pay" | "booked" | "tool" | "chat" | "code";

export type TimelineStep = { at: number; name: string; detail: string | null; phase: StepPhase };
/** A page opened: when (seconds into the visit), how long they stayed (null: not known), and the steps taken on it. */
export type TimelinePage = { at: number; path: string; seconds: number | null; steps: TimelineStep[] };

const PHASES: Record<string, StepPhase> = {
  time: "book",
  details: "book",
  contact: "book",
  pay: "pay",
  paid: "pay",
  failed: "pay",
  plan: "pay",
  booked: "booked",
  tool_used: "tool",
  pdf: "tool",
  whatsapp: "chat",
  call: "chat",
  code: "code",
  code_ok: "code",
  code_bad: "code",
};

/**
 * A visit's pages in order, each with its time (until the next page; the
 * last until the visit's last moment, which a leave beacon sets) and the
 * steps taken on it. The same page twice in a row is one stay. Steps said
 * before any page belong to the landing page.
 */
export const visitTimeline = (visit: Pick<PersonVisit, "events" | "startedAt" | "lastAt" | "landing">): TimelinePage[] => {
  const pages: TimelinePage[] = [];
  for (const [at, name, detail] of visit.events) {
    if (name === "view") {
      const path = detail ?? visit.landing;
      if (pages.at(-1)?.path === path) continue;
      pages.push({ at, path, seconds: null, steps: [] });
      continue;
    }
    const phase = PHASES[name];
    if (!phase) continue;
    if (pages.length === 0) pages.push({ at: 0, path: visit.landing, seconds: null, steps: [] });
    pages.at(-1)!.steps.push({ at, name, detail: detail ?? null, phase });
  }
  const length = Math.max(0, Math.round((Date.parse(visit.lastAt) - Date.parse(visit.startedAt)) / 1000));
  pages.forEach((page, index) => {
    const next = pages[index + 1];
    const until = next ? next.at : length;
    page.seconds = until > page.at ? until - page.at : null;
  });
  return pages;
};

/** "45 s", "2 min 10 s", "2 min", "1 h 5 min". */
export const durationText = (seconds: number, words: { hours: string; minutes: string; seconds: string }): string => {
  const total = Math.max(0, Math.round(seconds));
  const fill = (template: string, count: number) => template.replace("{count}", String(count));
  if (total < 60) return fill(words.seconds, total);
  if (total < 3600) {
    const rest = total % 60;
    return [fill(words.minutes, Math.floor(total / 60)), rest ? fill(words.seconds, rest) : null].filter(Boolean).join(" ");
  }
  const minutes = Math.floor((total % 3600) / 60);
  return [fill(words.hours, Math.floor(total / 3600)), minutes ? fill(words.minutes, minutes) : null].filter(Boolean).join(" ");
};

/** How long after one visit ended the next began: "20 min later", "3 h later", "1 day later", "5 days later". */
export const gapText = (endedAt: string, startedAt: string, words: { minutes: string; hours: string; day: string; days: string }): string => {
  const minutes = Math.max(0, Math.round((Date.parse(startedAt) - Date.parse(endedAt)) / 60_000));
  if (minutes < 60) return words.minutes.replace("{count}", String(minutes));
  if (minutes < 24 * 60) return words.hours.replace("{count}", String(Math.floor(minutes / 60)));
  const days = Math.floor(minutes / (24 * 60));
  return days === 1 ? words.day : words.days.replace("{count}", String(days));
};

/** A Rashifal sign's page as its sign and period ("mesh", "weekly"), or null. */
export const rashiPage = (path: string): { rashi: string; period: string } | null => {
  const key = rashiOfPath(path);
  if (!key) return null;
  const [period, rashi] = key.split("|") as [string, string];
  return { rashi, period };
};

/** What to call someone: the client's name, else their email, else "A visitor from {city}", else "A visitor". */
export const visitorName = (
  person: { name: string | null; email: string } | null,
  city: string | null,
  words: { visitor: string; visitorFrom: string },
): string => (person ? person.name || person.email : city ? words.visitorFrom.replace("{city}", city) : words.visitor);

/** Still on the site: heard from in the last 5 minutes (a visit ends after 30 quiet minutes; most leave a leave beacon). */
export const onSiteNow = (lastAt: string, now: number): boolean => now - Date.parse(lastAt) < 5 * 60_000;

/** What a person did over all their visits, for the chips on top: booked, each free tool (with its PDF), Rashifal signs read, chats, calls and codes. */
export type PersonDid = {
  booked: boolean;
  tools: { tool: FreeToolKey; pdf: boolean }[];
  rashis: string[];
  whatsapp: boolean;
  call: boolean;
  codes: string[];
};

const TOOL_KEYS: readonly FreeToolKey[] = ["kundli", "milan", "manglik", "panchang", "rashifal"];

export const personDid = (journey: Pick<PersonJourney, "rows">): PersonDid => {
  const tools = new Map<FreeToolKey, boolean>();
  const rashis = new Set<string>();
  const codes = new Set<string>();
  let booked = false;
  let whatsapp = false;
  let call = false;
  // Oldest first, so the chips read in the order they happened.
  for (const visit of [...journey.rows].reverse()) {
    if (visit.booking || (visit.steps & (128 | 65536)) !== 0) booked = true;
    for (const [, name, detail] of visit.events) {
      if ((name === "tool_used" || name === "pdf") && TOOL_KEYS.includes(detail as FreeToolKey)) {
        const tool = detail as FreeToolKey;
        tools.set(tool, (tools.get(tool) ?? false) || name === "pdf");
      } else if (name === "view" && detail) {
        const sign = rashiPage(detail);
        if (sign) rashis.add(sign.rashi);
      } else if (name === "whatsapp") whatsapp = true;
      else if (name === "call") call = true;
      else if (name === "code" && detail) codes.add(detail.split(":")[0]!.toUpperCase());
    }
  }
  return { booked, tools: [...tools].map(([tool, pdf]) => ({ tool, pdf })), rashis: [...rashis], whatsapp, call, codes: [...codes] };
};
