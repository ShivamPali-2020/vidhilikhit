import { describe, expect, it } from "vitest";
import type { PersonVisit } from "@/types";
import { durationText, gapText, onSiteNow, personDid, rashiPage, visitorName, visitTimeline } from "./person";

const visit = (events: PersonVisit["events"], seconds: number, more: Partial<PersonVisit> = {}): PersonVisit => ({
  id: "v1",
  startedAt: "2026-12-15T10:00:00.000Z",
  lastAt: new Date(Date.parse("2026-12-15T10:00:00.000Z") + seconds * 1000).toISOString(),
  newVisitor: false,
  source: "direct",
  medium: null,
  campaign: null,
  content: null,
  link: null,
  linkName: null,
  landing: "/en/",
  device: "mobile",
  lang: "en",
  city: null,
  views: events.filter((event) => event[1] === "view").length,
  steps: 0,
  events,
  booking: null,
  ...more,
});

const durations = { hours: "{count} h", minutes: "{count} min", seconds: "{count} s" };

describe("a person's journey", () => {
  it("gives each page its time and the steps taken on it, the last page up to when they left", () => {
    const pages = visitTimeline(
      visit(
        [
          [0, "view", "/en/"],
          [12, "view", "/en/kundli/"],
          [12, "view", "/en/kundli/"],
          [80, "tool_used", "kundli"],
          [95, "pdf", "kundli"],
          [140, "view", "/en/book/career-consultation/"],
          [170, "time", "career-consultation"],
          [200, "whatsapp", "/en/book/career-consultation/"],
        ],
        260,
      ),
    );
    expect(pages.map((page) => [page.path, page.seconds, page.steps.map((step) => [step.name, step.phase])])).toEqual([
      ["/en/", 12, []],
      ["/en/kundli/", 128, [["tool_used", "tool"], ["pdf", "tool"]]],
      ["/en/book/career-consultation/", 120, [["time", "book"], ["whatsapp", "chat"]]],
    ]);
  });

  it("puts steps said before any page on the landing page, and knows no time without a later moment", () => {
    const pages = visitTimeline(visit([[3, "whatsapp", "/en/"]], 0, { landing: "/hi/services/" }));
    expect(pages).toEqual([{ at: 0, path: "/hi/services/", seconds: null, steps: [{ at: 3, name: "whatsapp", detail: "/en/", phase: "chat" }] }]);
  });

  it("says durations and gaps in plain words", () => {
    expect(durationText(45, durations)).toBe("45 s");
    expect(durationText(130, durations)).toBe("2 min 10 s");
    expect(durationText(120, durations)).toBe("2 min");
    expect(durationText(3900, durations)).toBe("1 h 5 min");
    const gaps = { minutes: "{count} min later", hours: "{count} h later", day: "The next day", days: "{count} days later" };
    expect(gapText("2026-12-15T10:00:00Z", "2026-12-15T10:20:00Z", gaps)).toBe("20 min later");
    expect(gapText("2026-12-15T10:00:00Z", "2026-12-15T13:30:00Z", gaps)).toBe("3 h later");
    expect(gapText("2026-12-15T10:00:00Z", "2026-12-16T11:00:00Z", gaps)).toBe("The next day");
    expect(gapText("2026-12-15T10:00:00Z", "2026-12-20T11:00:00Z", gaps)).toBe("5 days later");
  });

  it("names a visitor by the client, else the city, and knows who is on the site now", () => {
    const words = { visitor: "A visitor", visitorFrom: "A visitor from {city}" };
    expect(visitorName({ name: "Asha", email: "asha@example.com" }, "Pune", words)).toBe("Asha");
    expect(visitorName({ name: null, email: "asha@example.com" }, "Pune", words)).toBe("asha@example.com");
    expect(visitorName(null, "Pune", words)).toBe("A visitor from Pune");
    expect(visitorName(null, null, words)).toBe("A visitor");
    const now = Date.parse("2026-12-15T10:10:00Z");
    expect(onSiteNow("2026-12-15T10:06:00Z", now)).toBe(true);
    expect(onSiteNow("2026-12-15T10:04:00Z", now)).toBe(false);
  });

  it("reads a Rashifal sign's page", () => {
    expect(rashiPage("/hi/horoscope/weekly/mesh/")).toEqual({ rashi: "mesh", period: "weekly" });
    expect(rashiPage("/en/horoscope/")).toBeNull();
  });

  it("sums up what they did over all their visits", () => {
    const newer = visit([[0, "view", "/en/horoscope/today/meen/"], [30, "code", "diwali:ok"], [40, "whatsapp", "/en/"]], 60, { booking: { id: "b1", service: "career-consultation", status: "confirmed" } });
    const older = visit([[0, "view", "/en/kundli/"], [20, "tool_used", "kundli"], [25, "tool_used", "milan"], [30, "pdf", "kundli"], [40, "pdf", "tarot"]], 60);
    expect(personDid({ rows: [newer, older] })).toEqual({
      booked: true,
      tools: [
        { tool: "kundli", pdf: true },
        { tool: "milan", pdf: false },
      ],
      rashis: ["meen"],
      whatsapp: true,
      call: false,
      codes: ["DIWALI"],
    });
  });
});
