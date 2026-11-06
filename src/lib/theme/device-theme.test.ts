import { describe, expect, it } from "vitest";
import { deviceThemeScript, LAPTOP_QUERY } from "./device-theme";

/** Runs the head script against a pretend browser: what it saved, and whether the page is dark. */
const run = (options: { laptop: boolean; saved?: string | null; blocked?: boolean }) => {
  const store = new Map<string, string>(options.saved ? [["theme", options.saved]] : []);
  const classes = new Set<string>();
  const queries: string[] = [];
  const localStorage = {
    getItem: (key: string) => {
      if (options.blocked) throw new Error("blocked");
      return store.get(key) ?? null;
    },
    setItem: (key: string, value: string) => store.set(key, value),
  };
  const window = {
    matchMedia: (query: string) => {
      queries.push(query);
      return { matches: options.laptop };
    },
  };
  const document = { documentElement: { classList: { add: (name: string) => classes.add(name) } } };
  new Function("localStorage", "window", "document", deviceThemeScript)(localStorage, window, document);
  return { saved: store.get("theme") ?? null, dark: classes.has("dark"), queries };
};

describe("the theme a device starts with", () => {
  it("is dark on a laptop and light on a phone, saved for next time", () => {
    expect(run({ laptop: true })).toMatchObject({ saved: "dark", dark: true, queries: [LAPTOP_QUERY] });
    expect(run({ laptop: false })).toMatchObject({ saved: "light", dark: false });
  });

  it("never overrides the visitor's own pick", () => {
    expect(run({ laptop: true, saved: "light" })).toMatchObject({ saved: "light", dark: false, queries: [] });
    expect(run({ laptop: false, saved: "dark" })).toMatchObject({ saved: "dark", dark: true });
  });

  it("treats anything else saved (an old 'system') as no pick", () => {
    expect(run({ laptop: true, saved: "system" })).toMatchObject({ saved: "dark", dark: true });
  });

  it("leaves the page light when storage is blocked", () => {
    expect(run({ laptop: true, blocked: true })).toMatchObject({ dark: false });
  });
});
