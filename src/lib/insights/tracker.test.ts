import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOOKING_CHAT } from "./journey";
import { leave, ping, trackNudge, trackTool, withWebsiteRef } from "./tracker";

const VISITOR = "7a3c9e10-1b2c-4d5e-8f90-123456789abc";
const VISIT = "0f1e2d3c-4b5a-4968-8776-5a4b3c2d1e0f";
const CHAT = "https://wa.me/919999999999";

const textOf = (href: string): string | null => new URL(href).searchParams.get("text");

/** A browser in Node: storage holding a visit that's under way, and what the tracker reads. */
const browser = (navigatorFields: Record<string, unknown> = {}) => {
  const store = new Map<string, string>([["vl-journey", JSON.stringify({ v: VISITOR, s: VISIT, start: Date.now(), at: Date.now(), isNew: false, src: "instagram", cmp: null, land: "/en/" })]]);
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
    location: { search: "", host: "vidhilikhit.in", pathname: "/en/services/" },
    setTimeout: () => 1,
    clearTimeout: () => undefined,
  });
  vi.stubGlobal("document", { referrer: "", documentElement: { lang: "en" } });
  vi.stubGlobal("navigator", { webdriver: false, doNotTrack: null, ...navigatorFields });
};

describe("the last line of a WhatsApp message from the site", () => {
  beforeEach(() => browser());
  afterEach(() => vi.unstubAllGlobals());

  it("ends a booking chat with the visitor's website code", () => {
    const href = withWebsiteRef(`${CHAT}?text=${encodeURIComponent("I would like to book the Career consultation.")}`, true);
    expect(textOf(href)).toBe("I would like to book the Career consultation.\n\nWebsite code: VL-F8Y9W4");
  });

  it("ends any other chat with just where it came from", () => {
    expect(textOf(withWebsiteRef(`${CHAT}?text=${encodeURIComponent("I would like to ask about a consultation.")}`))).toBe(
      "I would like to ask about a consultation.\n\nSource: website",
    );
    expect(textOf(withWebsiteRef(CHAT))).toBe("Source: website");
  });

  it("gives a booking chat from a browser that isn't counted only the source", () => {
    vi.unstubAllGlobals();
    browser({ doNotTrack: "1" });
    expect(textOf(withWebsiteRef(`${CHAT}?text=Book`, true))).toBe("Book\n\nSource: website");
  });

  it("adds the line once, and leaves other links alone", () => {
    const booking = withWebsiteRef(`${CHAT}?text=Book`, true);
    expect(withWebsiteRef(booking, true)).toBe(booking);
    const chat = withWebsiteRef(`${CHAT}?text=Hello`);
    expect(withWebsiteRef(chat)).toBe(chat);
    expect(withWebsiteRef("tel:+919999999999", true)).toBe("tel:+919999999999");
    expect(withWebsiteRef("/en/book/career-consultation/", true)).toBe("/en/book/career-consultation/");
  });

  it("marks booking links with one attribute the tracker reads", () => {
    expect(BOOKING_CHAT).toEqual({ "data-wa": "book" });
  });
});

type Page = {
  search?: string;
  referrer?: string;
  pathname?: string;
  stored?: Record<string, unknown> | null;
  session?: Record<string, string>;
  navigatorFields?: Record<string, unknown>;
  /** Signed in on this browser as this account (supabase-js's stored session), and as staff. */
  account?: string;
  staff?: boolean;
  /** Siddhesh or his team have used this browser before (the lasting `vl-team` mark), signed in or not. */
  teamBrowser?: boolean;
  /** What `link_visit()` answers. */
  linkError?: boolean;
};

/** The session supabase-js keeps for the project at `https://testref.supabase.co`. */
const SESSION_KEY = "sb-testref-auth-token";

/**
 * A fresh tracker (its own module state, as on a new page load) in a fuller
 * browser: storage, the address bar (`replaced`), the beacons it sends, and
 * the `link_visit()` calls made through supabase-js (`rpc`, `loaded`).
 */
const loadPage = async ({ search = "", referrer = "", pathname = "/en/", stored = null, session = {}, navigatorFields = {}, account, staff = false, teamBrowser = false, linkError = false }: Page) => {
  vi.resetModules();
  const rpc = vi.fn(async () => (linkError ? { data: null, error: { message: "offline" } } : { data: true, error: null }));
  const loaded = vi.fn(async () => ({ rpc }));
  vi.doMock("@/config/env", () => ({ getPublicEnv: () => ({ supabaseUrl: "https://testref.supabase.co", apiUrl: "https://testref.supabase.co/functions/v1/api" }) }));
  vi.doMock("@/lib/supabase/client", () => ({ getSupabase: loaded }));
  const store = new Map<string, string>(stored ? [["vl-journey", JSON.stringify(stored)]] : []);
  if (account) {
    store.set(SESSION_KEY, JSON.stringify({ access_token: "token", user: { id: account } }));
    store.set("vl-me", JSON.stringify({ firstName: "Asha", initial: "A", gender: null, moonSign: null, staff }));
  }
  if (teamBrowser) store.set("vl-team", "1");
  const tab = new Map<string, string>(Object.entries(session));
  const replaced: string[] = [];
  const beacons: Blob[] = [];
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
    sessionStorage: { getItem: (key: string) => tab.get(key) ?? null, setItem: (key: string, value: string) => void tab.set(key, value), removeItem: (key: string) => void tab.delete(key) },
    location: { search, host: "vidhilikhit.in", pathname, hash: "" },
    addEventListener: () => undefined,
    history: { state: { __NA: true }, replaceState: (_state: unknown, _unused: string, url: string) => void replaced.push(url) },
    setTimeout: () => 1,
    clearTimeout: () => undefined,
    setInterval: () => 1,
  });
  vi.stubGlobal("document", { referrer, documentElement: { lang: "en" }, addEventListener: () => undefined });
  vi.stubGlobal("navigator", { webdriver: false, doNotTrack: null, sendBeacon: (_url: string, blob: Blob) => beacons.push(blob) > 0, ...navigatorFields });
  const tracker = await import("./tracker");
  const visit = () => JSON.parse(store.get("vl-journey") ?? "null") as Record<string, unknown> | null;
  const sent = async () => Promise.all(beacons.map(async (blob) => JSON.parse(await blob.text()) as Record<string, unknown>));
  /** Signs out (supabase-js removes its session), or in as another account. */
  const signIn = (id: string | null) => (id ? store.set(SESSION_KEY, JSON.stringify({ access_token: "token", user: { id } })) : store.delete(SESSION_KEY));
  return { tracker, visit, sent, replaced, tab, rpc, loaded, signIn };
};

const ongoing = (fields: Record<string, unknown> = {}) => ({ v: VISITOR, s: VISIT, start: Date.now() - 5 * 60_000, at: Date.now() - 60_000, isNew: false, src: "google", med: "search", cmp: null, cnt: null, lnk: null, land: "/en/", ...fields });

describe("where a visit came from, in the browser", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps every tag of the link, sends them, and takes them out of the address bar (an offer code stays)", async () => {
    const page = await loadPage({ search: "?utm_source=IG&utm_medium=Social&utm_campaign=Diwali 2026&utm_content=story&utm_id=k7m2qd&code=DIWALI", referrer: "https://l.instagram.com/" });
    page.tracker.trackView("/en/");
    expect(page.visit()).toMatchObject({ isNew: true, src: "instagram", med: "social", cmp: "diwali-2026", cnt: "story", lnk: "k7m2qd", land: "/en/" });
    expect(page.replaced).toEqual(["/en/?code=DIWALI"]);
    page.tracker.flush();
    expect((await page.sent())[0]).toMatchObject({ src: "instagram", med: "social", cmp: "diwali-2026", cnt: "story", lnk: "k7m2qd", land: "/en/", n: 1 });
  });

  it("starts a new visit at once for a link with different tags, the same visitor", async () => {
    const page = await loadPage({ search: "?utm_source=whatsapp&utm_medium=status", stored: ongoing() });
    page.tracker.trackView("/en/");
    expect(page.visit()).toMatchObject({ v: VISITOR, isNew: false, src: "whatsapp", med: "status", cmp: null, lnk: null });
    expect(page.visit()?.s).not.toBe(VISIT);
  });

  it("keeps the visit for the same link again, another page, or a site sending them without tags", async () => {
    const same = ongoing({ src: "instagram", med: "social", cmp: "diwali-2026", lnk: "k7m2qd" });
    for (const page of [
      await loadPage({ search: "?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026&utm_id=k7m2qd", stored: same }),
      await loadPage({ referrer: "https://vidhilikhit.in/en/", pathname: "/en/services/", stored: same }),
      await loadPage({ referrer: "https://www.facebook.com/", stored: same }),
    ]) {
      page.tracker.trackView("/en/services/");
      expect(page.visit()).toMatchObject({ s: VISIT, src: "instagram", lnk: "k7m2qd" });
    }
  });

  it("counts the site that sent them to the home address, not our own home page", async () => {
    const page = await loadPage({ referrer: "https://vidhilikhit.in/", session: { "vl-jump-referrer": "https://www.google.com/" } });
    page.tracker.trackView("/en/");
    expect(page.visit()).toMatchObject({ src: "google", med: "search" });
    expect(page.tab.has("vl-jump-referrer")).toBe(false);
  });

  it("counts a jump with no site behind it as direct, not as where the last visit came from", async () => {
    const page = await loadPage({ referrer: "https://vidhilikhit.in/", session: { "vl-jump-referrer": "" }, stored: ongoing({ at: Date.now() - 2 * 60 * 60_000 }) });
    page.tracker.trackView("/en/");
    expect(page.visit()).toMatchObject({ src: "direct", med: null });
    expect(page.visit()?.s).not.toBe(VISIT);
  });

  it("doesn't count a browser the team have used, after they sign out too", async () => {
    const signedOut = await loadPage({ search: "?utm_source=ig", teamBrowser: true });
    signedOut.tracker.trackView("/en/");
    expect(signedOut.visit()).toBeNull();
    expect(signedOut.replaced).toEqual(["/en/"]);
    signedOut.tracker.flush();
    expect(await signedOut.sent()).toEqual([]);

    const staff = await loadPage({ account: VISITOR, staff: true });
    staff.tracker.trackView("/en/");
    expect(staff.visit()).toBeNull();

    const client = await loadPage({ account: VISITOR });
    client.tracker.trackView("/en/");
    expect(client.visit()).not.toBeNull();
  });

  it("cleans the address bar for a browser that isn't counted too", async () => {
    const page = await loadPage({ search: "?utm_source=ig&gclid=1", navigatorFields: { doNotTrack: "1" } });
    page.tracker.trackView("/en/");
    expect(page.visit()).toBeNull();
    expect(page.replaced).toEqual(["/en/"]);
  });

  it("says the link's offer code in a booking chat, above the website code", async () => {
    const page = await loadPage({ search: "?code=diwali", stored: ongoing({ v: VISITOR }) });
    page.tracker.startJourney({ ref: "Website code: {ref}", source: "Source: website", code: "Offer code: {code}" });
    expect(page.tab.get("vl-offer-code")).toBe("DIWALI");
    expect(textOf(page.tracker.withWebsiteRef(`${CHAT}?text=Book`, true))).toBe("Book\n\nOffer code: DIWALI\nWebsite code: VL-F8Y9W4");
    expect(textOf(page.tracker.withWebsiteRef(`${CHAT}?text=Hello`))).toBe("Hello\n\nSource: website");
  });
});

const ASHA = "11111111-2222-4333-8444-555555555555";
const RAVI = "66666666-7777-4888-9999-aaaaaaaaaaaa";

describe("a visit made while signed in", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/config/env");
    vi.doUnmock("@/lib/supabase/client");
  });

  it("is linked to the account once, through link_visit()", async () => {
    const page = await loadPage({ account: ASHA, stored: ongoing() });
    page.tracker.trackView("/en/");
    await vi.waitFor(() => expect(page.visit()?.u).toBe(ASHA));
    expect(page.rpc).toHaveBeenCalledExactlyOnceWith("link_visit", { p_visit: VISIT });

    page.tracker.trackView("/en/services/");
    await page.tracker.linkAccount();
    expect(page.rpc).toHaveBeenCalledOnce();
    expect(page.visit()?.s).toBe(VISIT);
  });

  it("starts a new visit when they sign out, or someone else signs in", async () => {
    const out = await loadPage({ stored: ongoing({ u: ASHA }) });
    out.tracker.trackView("/en/");
    expect(out.visit()).toMatchObject({ v: VISITOR, u: null, isNew: false });
    expect(out.visit()?.s).not.toBe(VISIT);
    expect(out.loaded).not.toHaveBeenCalled();

    const other = await loadPage({ account: RAVI, stored: ongoing({ u: ASHA }) });
    other.tracker.trackView("/en/");
    const next = other.visit()?.s;
    expect(next).not.toBe(VISIT);
    await vi.waitFor(() => expect(other.visit()?.u).toBe(RAVI));
    expect(other.rpc).toHaveBeenCalledExactlyOnceWith("link_visit", { p_visit: next });
  });

  it("links the visit when they sign in on the page", async () => {
    const page = await loadPage({ stored: ongoing() });
    page.tracker.trackView("/en/");
    expect(page.loaded).not.toHaveBeenCalled();
    page.signIn(ASHA);
    await page.tracker.linkAccount();
    expect(page.visit()).toMatchObject({ s: VISIT, u: ASHA });
  });

  it("loads nothing for visitors who aren't signed in, or for staff", async () => {
    const visitor = await loadPage({});
    visitor.tracker.trackView("/en/");
    await visitor.tracker.linkAccount();
    expect(visitor.loaded).not.toHaveBeenCalled();

    const staff = await loadPage({ account: ASHA, staff: true });
    staff.tracker.trackView("/en/");
    await staff.tracker.linkAccount();
    expect(staff.visit()).toBeNull();
    expect(staff.loaded).not.toHaveBeenCalled();
  });

  it("tries again on the next page when linking failed", async () => {
    const page = await loadPage({ account: ASHA, stored: ongoing(), linkError: true });
    page.tracker.trackView("/en/");
    await vi.waitFor(() => expect(page.rpc).toHaveBeenCalledOnce());
    await page.tracker.linkAccount();
    expect(page.rpc).toHaveBeenCalledTimes(2);
    expect(page.visit()?.u).toBeNull();
  });
});

describe("when a page is hidden or left", () => {
  const sent: Blob[] = [];
  const bodies = async () => Promise.all(sent.map(async (blob) => JSON.parse(await blob.text()) as Record<string, unknown>));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse("2026-12-17T10:00:00+05:30"));
    sent.length = 0;
    browser({ sendBeacon: (_url: string, blob: Blob) => sent.push(blob) > 0 });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sends a leave beacon saying only when, once, so the last page gets a time", async () => {
    vi.setSystemTime(Date.now() + 90_000);
    leave();
    leave();
    const [body] = await bodies();
    expect(sent).toHaveLength(1);
    expect(body).toMatchObject({ v: VISITOR, s: VISIT, a: 90_000, e: [], l: 1 });
    // Later, hidden again: another.
    vi.setSystemTime(Date.now() + 60_000);
    leave();
    expect(sent).toHaveLength(2);
  });

  it("sends what's noted instead, when there is something (a tool's PDF)", async () => {
    vi.setSystemTime(Date.now() + 10_000);
    trackTool("kundli", "used");
    trackTool("kundli", "pdf");
    leave();
    const [body] = await bodies();
    expect(body!.l).toBeUndefined();
    expect((body!.e as unknown[][]).map((event) => event.slice(1))).toEqual([
      ["tool_used", "kundli"],
      ["pdf", "kundli"],
    ]);
  });

  it("sends the nudge card's steps at once, an Ask from it saying asked too", async () => {
    vi.setSystemTime(Date.now() + 10_000);
    trackNudge("milan", "seen");
    trackNudge("milan", "ask");
    const events = (await bodies()).flatMap((body) => (body.e as unknown[][]).map((event) => event.slice(1)));
    expect(events).toEqual([
      ["nudged", "milan"],
      ["asked", "milan"],
      ["nudge_ask", "milan"],
    ]);
  });

  it("pings once a minute while the tab shows, only marking them seen (Live now)", async () => {
    vi.setSystemTime(Date.now() + 10 * 60_000);
    ping();
    // Another within 50 seconds of a beacon: not needed.
    vi.setSystemTime(Date.now() + 30_000);
    ping();
    const [body] = await bodies();
    expect(sent).toHaveLength(1);
    expect(body).toMatchObject({ v: VISITOR, s: VISIT, e: [], p: 1 });
    expect(body!.l).toBeUndefined();
    // The tab showing again pings after 5 seconds.
    vi.setSystemTime(Date.now() + 6_000);
    ping(true);
    expect(sent).toHaveLength(2);
  });

  it("never pings a hidden tab, a visit over (pings don't keep it going), or a browser that isn't counted", () => {
    vi.stubGlobal("document", { referrer: "", documentElement: { lang: "en" }, visibilityState: "hidden" });
    vi.setSystemTime(Date.now() + 2 * 60_000);
    ping();
    expect(sent).toHaveLength(0);
    vi.stubGlobal("document", { referrer: "", documentElement: { lang: "en" }, visibilityState: "visible" });
    vi.setSystemTime(Date.now() + 31 * 60_000);
    ping();
    expect(sent).toHaveLength(0);
    vi.unstubAllGlobals();
    browser({ doNotTrack: "1", sendBeacon: (_url: string, blob: Blob) => sent.push(blob) > 0 });
    vi.setSystemTime(Date.now() + 60_000);
    ping();
    expect(sent).toHaveLength(0);
  });

  it("says nothing for a visit already over, or a browser that isn't counted", () => {
    vi.setSystemTime(Date.now() + 31 * 60_000);
    leave();
    expect(sent).toHaveLength(0);
    vi.unstubAllGlobals();
    browser({ doNotTrack: "1", sendBeacon: (_url: string, blob: Blob) => sent.push(blob) > 0 });
    vi.setSystemTime(Date.now() + 60_000);
    leave();
    expect(sent).toHaveLength(0);
  });
});
