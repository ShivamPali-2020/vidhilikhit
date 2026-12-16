import { getPublicEnv } from "@/config/env";
import type { AccountProfile, BirthDetails, Gender, Me } from "@/types";

/**
 * A small note on this device about who is signed in (`Me`): first name,
 * avatar letter, gender and Moon sign. Pages read it for personal touches
 * without loading supabase-js (`useMe()` in `src/hooks/use-me.ts`). It only
 * counts while this browser still holds a Supabase session, so signing out
 * (anywhere) hides it at once.
 */

const KEY = "vl-me";
/** Fired on this tab when the note changes (`storage` only fires on other tabs). */
const CHANGE = "vl-me-change";
/**
 * A second, lasting mark: this browser is one Siddhesh or his team use. Unlike
 * the note it stays after signing out, so the website's visit tracking keeps
 * skipping the browser (`src/lib/insights/tracker.ts`). A client signing in on
 * it takes the mark away.
 */
const TEAM_KEY = "vl-team";

/** Where supabase-js keeps the session: `sb-<project ref>-auth-token`. */
const sessionKey = (): string => `sb-${new URL(getPublicEnv().supabaseUrl).hostname.split(".")[0]}-auth-token`;

const GENDERS: readonly Gender[] = ["male", "female"];

/** Checks a stored note field by field; anything odd gives null. */
export const parseMe = (raw: string): Me | null => {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { firstName, initial, gender, moonSign, staff } = value as Record<string, unknown>;
    if (typeof firstName !== "string" || typeof initial !== "string" || !initial) return null;
    return {
      firstName: firstName.slice(0, 40),
      initial: Array.from(initial)[0] ?? "",
      gender: GENDERS.includes(gender as Gender) ? (gender as Gender) : null,
      moonSign: Number.isInteger(moonSign) && (moonSign as number) >= 0 && (moonSign as number) < 12 ? (moonSign as number) : null,
      staff: staff === true,
    };
  } catch {
    return null;
  }
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The signed-in account's ID as this browser's session holds it, else null.
 * Only for the website's own bookkeeping (which visit is whose, in
 * `src/lib/insights/tracker.ts`): the database takes the account from the
 * session itself.
 */
export const sessionAccount = (): string | null => {
  try {
    const raw = window.localStorage.getItem(sessionKey());
    if (!raw) return null;
    const id = (JSON.parse(raw) as { user?: { id?: unknown } } | null)?.user?.id;
    return typeof id === "string" && UUID.test(id) ? id : null;
  } catch {
    return null;
  }
};

/** The stored note while a session exists, else "" (a string, so React can compare snapshots). */
export const meSnapshot = (): string => {
  try {
    if (!window.localStorage.getItem(sessionKey())) return "";
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

/** Calls `onChange` whenever the note or the session changes, in this tab or another. */
export const subscribeMe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
};

const store = (value: string | null) => {
  try {
    if (value) window.localStorage.setItem(KEY, value);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: no personal touches, nothing breaks.
  }
  window.dispatchEvent(new Event(CHANGE));
};

/** Sets or takes away the lasting team mark once the role is known. */
const markTeamBrowser = (staff: boolean) => {
  try {
    if (staff) window.localStorage.setItem(TEAM_KEY, "1");
    else window.localStorage.removeItem(TEAM_KEY);
  } catch {
    // Storage blocked: nothing is tracked from this browser anyway.
  }
};

/** Whether Siddhesh or his team have used this browser, signed in or not now. */
export const isTeamBrowser = (): boolean => {
  try {
    return window.localStorage.getItem(TEAM_KEY) === "1";
  } catch {
    return false;
  }
};

/** The first word of a name ("Asha Patil" → "Asha"). */
export const firstNameOf = (fullName: string): string => fullName.trim().split(/\s+/)[0] ?? "";

/** Moon sign (0–11) at birth. Loads only the bits of the engine it needs. */
export const moonSignOf = async (birth: BirthDetails): Promise<number> => {
  const [{ siderealLongitude }, { zonedTimeToUtc }, { rashiOf }] = await Promise.all([
    import("@/lib/astro/positions"),
    import("@/lib/astro/time"),
    import("@/lib/astro/zodiac"),
  ]);
  return rashiOf(siderealLongitude("moon", zonedTimeToUtc(birth.date, birth.time, birth.place.timeZone)));
};

/**
 * Remembers the person from their profile (after the account loads, or the
 * profile is saved). `staff` when their role is known; otherwise it stays as noted.
 */
export const rememberProfile = async (profile: AccountProfile, staff?: boolean): Promise<void> => {
  if (staff !== undefined) markTeamBrowser(staff);
  const firstName = firstNameOf(profile.fullName);
  let moonSign: number | null = null;
  if (profile.birthDetails) {
    try {
      moonSign = await moonSignOf(profile.birthDetails);
    } catch {
      // A chart that can't be calculated just means no rashi touches.
    }
  }
  const me: Me = {
    firstName,
    initial: (Array.from(firstName || profile.email)[0] ?? "").toUpperCase(),
    gender: profile.gender,
    moonSign,
    staff: staff ?? parseMe(meSnapshot())?.staff ?? false,
  };
  store(JSON.stringify(me));
};

/** The signed-in person's name and email as this browser's session holds them, else null. */
const sessionPerson = (): { name: string; email: string } | null => {
  try {
    const user = (JSON.parse(window.localStorage.getItem(sessionKey()) ?? "null") as { user?: { email?: unknown; user_metadata?: Record<string, unknown> } } | null)?.user;
    if (!user) return null;
    const meta = user.user_metadata ?? {};
    const name = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "";
    return { name, email: typeof user.email === "string" ? user.email : "" };
  } catch {
    return null;
  }
};

/**
 * Notes whether the person is Siddhesh or his team (the dashboard and the
 * account page check the role), and marks the browser for good (`vl-team`).
 * Staff without a note yet (signed in on the dashboard, never on their account
 * page) get one now, from the session. The website's visit tracking skips
 * staff by either (`src/lib/insights/tracker.ts`).
 */
export const rememberStaff = (staff: boolean): void => {
  markTeamBrowser(staff);
  const me = parseMe(meSnapshot());
  if (me) {
    if (me.staff !== staff) store(JSON.stringify({ ...me, staff }));
    return;
  }
  const person = staff ? sessionPerson() : null;
  if (!person) return;
  const firstName = firstNameOf(person.name);
  const note: Me = { firstName, initial: (Array.from(firstName || person.email)[0] ?? "?").toUpperCase(), gender: null, moonSign: null, staff: true };
  store(JSON.stringify(note));
};

/** Forgets the note (on signing out). The team mark stays. */
export const forgetMe = (): void => store(null);
