import { describe, expect, it } from "vitest";
import { JUMP_REFERRER_KEY } from "@/lib/insights/visits";
import { languageRedirectScript } from "./redirect-script";

/** Runs the home address's script in a pretend browser: where it jumps, and what it kept for the next page. */
const jump = ({ search = "", hash = "", referrer = "", saved = null as string | null, languages = ["en-IN"] }) => {
  const tab = new Map<string, string>();
  let went = "";
  const location = { search, hash, replace: (to: string) => void (went = to) };
  const run = new Function("location", "navigator", "localStorage", "sessionStorage", "document", languageRedirectScript());
  run(location, { languages }, { getItem: () => saved }, { setItem: (key: string, value: string) => void tab.set(key, value) }, { referrer });
  return { went, kept: tab.get(JUMP_REFERRER_KEY) };
};

describe("the home address's language jump", () => {
  it("picks the saved language, else the browser's, else English", () => {
    expect(jump({ saved: "mr" }).went).toBe("/mr/");
    expect(jump({ languages: ["hi-IN", "en"] }).went).toBe("/hi/");
    expect(jump({ languages: ["fr"] }).went).toBe("/en/");
  });

  it("keeps the link's words and hash, and the site that sent them for the next page", () => {
    expect(jump({ search: "?utm_source=instagram&utm_medium=social", hash: "#journey", referrer: "https://l.instagram.com/" })).toEqual({
      went: "/en/?utm_source=instagram&utm_medium=social#journey",
      kept: "https://l.instagram.com/",
    });
    expect(jump({}).kept).toBe("");
  });
});
