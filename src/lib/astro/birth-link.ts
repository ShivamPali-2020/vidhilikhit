import type { BirthDetails } from "@/types";
import { isValidTimeZone } from "./time";

/**
 * Birth details ↔ URL hash, so a result can be shared or reopened
 * (`/kundli/#n=Asha&d=1990-05-12&t=14:30&…`). The hash never reaches the
 * server, which keeps the promise that the site stores nothing.
 * Two charts on one page (Kundli Milan) use prefixes ("b", "g").
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** Adds one person's details to `params` under `prefix`. */
export const writeBirth = (params: URLSearchParams, birth: BirthDetails, prefix = ""): void => {
  params.set(`${prefix}n`, birth.name);
  params.set(`${prefix}d`, birth.date);
  params.set(`${prefix}t`, birth.time);
  params.set(`${prefix}p`, birth.place.name);
  params.set(`${prefix}la`, String(birth.place.latitude));
  params.set(`${prefix}lo`, String(birth.place.longitude));
  params.set(`${prefix}z`, birth.place.timeZone);
};

/** Reads one person's details, or null when anything is missing or malformed. */
export const readBirth = (params: URLSearchParams, prefix = ""): BirthDetails | null => {
  const get = (key: string) => params.get(`${prefix}${key}`) ?? "";
  const latitude = Number(get("la"));
  const longitude = Number(get("lo"));
  const timeZone = get("z");
  if (!DATE.test(get("d")) || !TIME.test(get("t"))) return null;
  if (!get("la") || !get("lo") || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (!isValidTimeZone(timeZone)) return null;
  return {
    name: get("n").slice(0, 80),
    date: get("d"),
    time: get("t"),
    place: { name: get("p").slice(0, 160), latitude, longitude, timeZone },
  };
};

/** The current page's hash as search params. */
export const hashParams = (): URLSearchParams => new URLSearchParams(window.location.hash.replace(/^#/, ""));

/** Replaces the hash without adding a history entry or scrolling. */
export const replaceHash = (params: URLSearchParams): void => {
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${params.toString()}`);
};

/** Removes the hash (and the details in it) without adding a history entry or scrolling. */
export const clearHash = (): void => {
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
};
