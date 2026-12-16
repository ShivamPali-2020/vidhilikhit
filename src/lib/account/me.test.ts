import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountProfile } from "@/types";

/**
 * `rememberStaff()`: the dashboard notes on this device that the person is
 * Siddhesh or his team, even when they never opened their account page (no
 * note yet), so the website's visit tracking skips them. The lasting team mark
 * (`vl-team`) keeps it skipping the browser after they sign out.
 */
vi.mock("@/config/env", () => ({ getPublicEnv: () => ({ supabaseUrl: "https://testref.supabase.co" }) }));

const SESSION_KEY = "sb-testref-auth-token";
let store: Map<string, string>;

const signIn = (user: Record<string, unknown>) => store.set(SESSION_KEY, JSON.stringify({ access_token: "token", user }));
const note = () => JSON.parse(store.get("vl-me") ?? "null") as Record<string, unknown> | null;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
    dispatchEvent: () => true,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("noting staff on this device", () => {
  it("makes a note for staff who signed in on the dashboard only, from their session", async () => {
    const { rememberStaff, parseMe, meSnapshot } = await import("./me");
    signIn({ id: "u1", email: "siddhesh@example.com", user_metadata: { full_name: "Siddhesh Joshi" } });
    rememberStaff(true);
    expect(note()).toEqual({ firstName: "Siddhesh", initial: "S", gender: null, moonSign: null, staff: true });
    expect(parseMe(meSnapshot())?.staff).toBe(true);
  });

  it("uses the email's first letter when the session has no name", async () => {
    const { rememberStaff } = await import("./me");
    signIn({ id: "u1", email: "helper@example.com" });
    rememberStaff(true);
    expect(note()).toMatchObject({ firstName: "", initial: "H", staff: true });
  });

  it("makes no note for a client, or without a session", async () => {
    const { rememberStaff } = await import("./me");
    signIn({ id: "u1", email: "asha@example.com" });
    rememberStaff(false);
    expect(note()).toBeNull();

    store.clear();
    rememberStaff(true);
    expect(note()).toBeNull();
  });

  it("updates an existing note, keeping its name and Moon sign", async () => {
    const { rememberStaff } = await import("./me");
    signIn({ id: "u1", email: "asha@example.com" });
    store.set("vl-me", JSON.stringify({ firstName: "Asha", initial: "A", gender: "female", moonSign: 3, staff: false }));
    rememberStaff(true);
    expect(note()).toEqual({ firstName: "Asha", initial: "A", gender: "female", moonSign: 3, staff: true });
    rememberStaff(false);
    expect(note()).toMatchObject({ firstName: "Asha", staff: false });
  });
});

describe("the lasting team mark on this browser", () => {
  const profile: AccountProfile = { id: "u1", email: "siddhesh@example.com", fullName: "Siddhesh Joshi", phone: "", locale: "en", birthDetails: null, gender: null };

  it("is set when the dashboard confirms staff, and stays after signing out", async () => {
    const { rememberStaff, forgetMe, isTeamBrowser, meSnapshot } = await import("./me");
    expect(isTeamBrowser()).toBe(false);
    signIn({ id: "u1", email: "siddhesh@example.com" });
    rememberStaff(true);
    expect(isTeamBrowser()).toBe(true);

    forgetMe();
    store.delete(SESSION_KEY);
    expect(meSnapshot()).toBe("");
    expect(isTeamBrowser()).toBe(true);
  });

  it("is set from the account page when the role is known, and left alone when it isn't", async () => {
    const { rememberProfile, isTeamBrowser } = await import("./me");
    signIn({ id: "u1", email: "siddhesh@example.com" });
    await rememberProfile(profile, true);
    expect(isTeamBrowser()).toBe(true);
    await rememberProfile({ ...profile, fullName: "Siddhesh S. Joshi" });
    expect(isTeamBrowser()).toBe(true);
  });

  it("goes when a client signs in on the browser", async () => {
    const { rememberProfile, rememberStaff, isTeamBrowser } = await import("./me");
    store.set("vl-team", "1");
    signIn({ id: "u2", email: "asha@example.com" });
    await rememberProfile({ ...profile, id: "u2", email: "asha@example.com", fullName: "Asha Patil" }, false);
    expect(isTeamBrowser()).toBe(false);

    store.set("vl-team", "1");
    rememberStaff(false);
    expect(isTeamBrowser()).toBe(false);
  });
});
