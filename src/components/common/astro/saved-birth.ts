import { isValidTimeZone } from "@/lib/astro/time";
import type { GeoPlace } from "@/types";
import { DEFAULT_TIME, emptyBirth, type BirthDraft } from "./BirthFields";

/**
 * Remembers what a visitor typed into a tool's form, in this browser only
 * (`localStorage`), so they can come back later and edit it. Nothing is sent
 * anywhere. Every field is checked on the way back in: a damaged or old entry
 * gives an empty field, never a broken form. Storage can be blocked (private
 * windows, strict settings); then nothing is remembered and the tool still works.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const readPlace = (value: unknown): GeoPlace | null => {
  if (!isRecord(value)) return null;
  const { name, latitude, longitude, timeZone } = value;
  if (typeof name !== "string" || typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (typeof timeZone !== "string" || !isValidTimeZone(timeZone)) return null;
  return { name: name.slice(0, 160), latitude, longitude, timeZone };
};

const readDraft = (value: unknown): BirthDraft => {
  if (!isRecord(value)) return emptyBirth();
  const { name, date, time, place } = value;
  return {
    name: typeof name === "string" ? name.slice(0, 80) : "",
    date: typeof date === "string" && DATE.test(date) ? date : "",
    time: typeof time === "string" && TIME.test(time) ? time : DEFAULT_TIME,
    place: readPlace(place),
  };
};

/** True when nothing has been filled in (the time still at its 12:00 PM start counts as empty). */
export const isEmptyDraft = (draft: BirthDraft): boolean =>
  !draft.name.trim() && !draft.date && (!draft.time || draft.time === DEFAULT_TIME) && !draft.place;

/** The drafts saved under `key` for each of `people`, or null when there are none. */
export const loadDrafts = <Person extends string>(
  key: string,
  people: readonly Person[],
): Record<Person, BirthDraft> | null => {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved)) return null;
    const drafts = Object.fromEntries(people.map((person) => [person, readDraft(saved[person])])) as Record<
      Person,
      BirthDraft
    >;
    return Object.values<BirthDraft>(drafts).every(isEmptyDraft) ? null : drafts;
  } catch {
    return null;
  }
};

/** Saves the drafts under `key`; all empty removes the entry instead. */
export const saveDrafts = (key: string, drafts: Record<string, BirthDraft>): void => {
  try {
    if (Object.values(drafts).every(isEmptyDraft)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(drafts));
  } catch {
    // Storage blocked or full: the details just aren't remembered.
  }
};

/** Forgets the drafts saved under `key`. */
export const clearDrafts = (key: string): void => {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
};
