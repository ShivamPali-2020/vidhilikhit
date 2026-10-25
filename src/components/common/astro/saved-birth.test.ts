import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDrafts, loadDrafts, saveDrafts } from "./saved-birth";

const KEY = "test-details";
const PEOPLE = ["boy", "girl"] as const;
const pune = { name: "Pune, Maharashtra, India", latitude: 18.52, longitude: 73.86, timeZone: "Asia/Kolkata" };
const empty = { name: "", date: "", time: "12:00", place: null };

describe("saved birth details", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("gives back exactly what was saved", () => {
    const drafts = { boy: { name: "Asha", date: "1990-05-12", time: "14:30", place: pune }, girl: empty };
    saveDrafts(KEY, drafts);
    expect(loadDrafts(KEY, PEOPLE)).toEqual(drafts);
  });

  it("forgets the entry when everything is empty, or when cleared", () => {
    saveDrafts(KEY, { boy: { ...empty, name: "Asha" }, girl: empty });
    saveDrafts(KEY, { boy: empty, girl: empty });
    expect(store.has(KEY)).toBe(false);
    saveDrafts(KEY, { boy: { ...empty, name: "Asha" }, girl: empty });
    clearDrafts(KEY);
    expect(loadDrafts(KEY, PEOPLE)).toBeNull();
  });

  it("drops damaged fields one by one instead of failing", () => {
    store.set(
      KEY,
      JSON.stringify({
        boy: { name: "Ravi", date: "12/05/1990", time: "2:30", place: { ...pune, latitude: 300 } },
        girl: { name: 7, date: "1992-02-02", time: "09:15", place: { ...pune, timeZone: "Mars/Olympus" } },
      }),
    );
    expect(loadDrafts(KEY, PEOPLE)).toEqual({
      boy: { name: "Ravi", date: "", time: "12:00", place: null },
      girl: { name: "", date: "1992-02-02", time: "09:15", place: null },
    });
  });

  it("ignores entries that aren't saved details at all", () => {
    store.set(KEY, "not json");
    expect(loadDrafts(KEY, PEOPLE)).toBeNull();
    store.set(KEY, JSON.stringify({ boy: "oops", girl: null }));
    expect(loadDrafts(KEY, PEOPLE)).toBeNull();
  });

  it("keeps working when the browser blocks storage", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
        removeItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(() => saveDrafts(KEY, { boy: { ...empty, name: "Asha" }, girl: empty })).not.toThrow();
    expect(loadDrafts(KEY, PEOPLE)).toBeNull();
    expect(() => clearDrafts(KEY)).not.toThrow();
  });
});
