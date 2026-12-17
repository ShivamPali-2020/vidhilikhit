import { describe, expect, it } from "vitest";
import { HANDOVER_KEY, HANDOVER_MAX, HANDOVER_MAX_AGE_MS, handOverClients, takeClientHandover } from "./client-handover";

const memory = () => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
};

describe("client handover", () => {
  it("hands the emails over once, tidied and without repeats", () => {
    const store = memory();
    handOverClients(store, ["A@x.com ", "a@x.com", "b@x.com", ""], "Drifting clients", 1_000);
    expect(takeClientHandover(store, 2_000)).toEqual({ emails: ["a@x.com", "b@x.com"], list: "Drifting clients", at: 1_000 });
    expect(store.items.has(HANDOVER_KEY)).toBe(false);
    expect(takeClientHandover(store, 2_000)).toBeNull();
  });

  it("ignores a stale, empty or broken handover", () => {
    const store = memory();
    handOverClients(store, ["a@x.com"], "New clients", 0);
    expect(takeClientHandover(store, HANDOVER_MAX_AGE_MS + 1)).toBeNull();
    handOverClients(store, [], "New clients", 0);
    expect(takeClientHandover(store, 1)).toBeNull();
    store.setItem(HANDOVER_KEY, "{not json");
    expect(takeClientHandover(store, 1)).toBeNull();
    expect(store.items.has(HANDOVER_KEY)).toBe(false);
    store.setItem(HANDOVER_KEY, JSON.stringify({ emails: ["nope", 3, "c@x.com"], list: "L", at: 5 }));
    expect(takeClientHandover(store, 6)?.emails).toEqual(["c@x.com"]);
  });

  it("keeps to the database's limit", () => {
    const store = memory();
    handOverClients(store, Array.from({ length: HANDOVER_MAX + 10 }, (_, at) => `c${at}@x.com`), "Lapsed clients", 0);
    expect(takeClientHandover(store, 1)?.emails).toHaveLength(HANDOVER_MAX);
  });
});
