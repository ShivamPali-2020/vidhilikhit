/**
 * The visitor's own rashi (Moon sign, 0 = Mesh … 11 = Meen) as found on this
 * device with "Find my rashi" on the Rashifal page, signed in or not. It marks
 * their card, starts the home page's wheel on it and adds "{rashi} today" to
 * the menu (`useMyRashi()` in `src/hooks/use-my-rashi.ts`, which falls back to
 * a signed-in person's profile, `Me.moonSign`).
 */

const KEY = "vl-my-rashi";
/** Fired on this tab when it changes (`storage` only fires on other tabs). */
const CHANGE = "vl-my-rashi-change";

/** The stored value, or "" (a string, so React can compare snapshots). */
export const foundRashiSnapshot = (): string => {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

/** A stored value as a rashi, or null when it's missing or odd. */
export const parseRashi = (raw: string): number | null => {
  const value = Number(raw);
  return raw !== "" && Number.isInteger(value) && value >= 0 && value < 12 ? value : null;
};

/** Calls `onChange` whenever it changes, in this tab or another. */
export const subscribeFoundRashi = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
};

/** Remembers the rashi found (null forgets it). */
export const rememberRashi = (rashi: number | null): void => {
  try {
    if (rashi === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, String(rashi));
  } catch {
    // Storage blocked: shown now, not remembered.
  }
  window.dispatchEvent(new Event(CHANGE));
};
