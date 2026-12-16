import { describe, expect, it } from "vitest";
import type { LinkNumbers, MarketingLinkCard } from "@/types";
import {
  agoText,
  badgesOf,
  fieldsFor,
  funnelWidths,
  groupByOccasion,
  occasionsOf,
  pageKindOf,
  pageNameOf,
  pagePath,
  placeOf,
  rankLinks,
  storyChart,
  storySteps,
  suggestedName,
  tipOf,
  topLinkId,
  totalsOf,
} from "./cards";

const NOW = Date.parse("2026-12-16T12:00:00+05:30");
const DAY = 24 * 60 * 60_000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

const NUMBERS: LinkNumbers = { visits: 0, visitors: 0, newVisitors: 0, looked: 0, bookPages: 0, chats: 0, bookings: 0, paise: 0, firstVisit: null, lastVisit: null };

const card = (id: string, extra: Partial<MarketingLinkCard> = {}): MarketingLinkCard => ({
  id,
  name: id,
  place: "instagram-bio",
  source: "instagram",
  medium: "social",
  content: "bio",
  occasion: null,
  campaign: null,
  page: "/",
  lang: "en",
  offerCode: null,
  createdByName: null,
  createdAt: ago(30),
  archivedAt: null,
  spark: [],
  ...NUMBERS,
  ...extra,
});

describe("marketing cards", () => {
  it("puts the best links first: bookings, then chats, then visits, then the newest", () => {
    const ranked = rankLinks([
      card("a", { visits: 50 }),
      card("b", { visits: 5, chats: 2 }),
      card("c", { visits: 1, bookings: 1 }),
      card("d", { visits: 50, createdAt: ago(1) }),
    ]);
    expect(ranked.map((item) => item.id)).toEqual(["c", "b", "d", "a"]);
  });

  it("names a top link only when one booked", () => {
    expect(topLinkId([card("a", { visits: 90 }), card("b", { visits: 3 })])).toBeNull();
    expect(topLinkId([card("a", { visits: 90, bookings: 1 }), card("b", { visits: 3, bookings: 2 })])).toBe("b");
  });

  it("badges a link: top, new in its first week, quiet after two weeks without a visit", () => {
    expect(badgesOf(card("a", { createdAt: ago(2) }), "a", NOW)).toEqual(["top", "new"]);
    expect(badgesOf(card("a", { createdAt: ago(40), lastVisit: "2026-11-20" }), null, NOW)).toEqual(["quiet"]);
    expect(badgesOf(card("a", { createdAt: ago(40), lastVisit: "2026-12-10" }), null, NOW)).toEqual([]);
  });

  it("gives one friendly tip when something's off", () => {
    expect(tipOf(card("a", { createdAt: ago(3) }), NOW)).toBe("notPosted");
    expect(tipOf(card("a", { createdAt: ago(1) }), NOW)).toBeNull();
    expect(tipOf(card("a", { visits: 25, lastVisit: "2026-12-15" }), NOW)).toBe("addCode");
    expect(tipOf(card("a", { visits: 25, offerCode: "DIWALI", lastVisit: "2026-12-15" }), NOW)).toBe("noChats");
    expect(tipOf(card("a", { visits: 25, chats: 4, lastVisit: "2026-12-15" }), NOW)).toBe("pasteCode");
    expect(tipOf(card("a", { visits: 25, chats: 4, bookings: 1, lastVisit: "2026-12-15" }), NOW)).toBeNull();
  });

  it("adds links up, leaving money out when it's hidden", () => {
    expect(totalsOf([card("a", { visits: 3, chats: 1, paise: 50_000 }), card("b", { visits: 2, bookings: 1, paise: 110_000 })])).toEqual({ visits: 5, chats: 1, bookings: 1, paise: 160_000 });
    expect(totalsOf([card("a", { paise: null })]).paise).toBeNull();
  });

  it("groups by occasion however it was typed, the best group first and no occasion last", () => {
    const groups = groupByOccasion([
      card("a", { occasion: "Diwali 2026", visits: 4 }),
      card("b", { occasion: null, visits: 100, bookings: 5 }),
      card("c", { occasion: "diwali 2026 ", visits: 6, bookings: 1 }),
      card("d", { occasion: "Navratri", visits: 9 }),
    ]);
    expect(groups.map((group) => group.key)).toEqual(["diwali-2026", "navratri", ""]);
    expect(groups[0]!.cards.map((item) => item.id)).toEqual(["c", "a"]);
    expect(groups[0]!.totals).toMatchObject({ visits: 10, bookings: 1 });
  });

  it("offers the occasions used before, newest first and once each", () => {
    expect(
      occasionsOf([
        { occasion: "Diwali 2026", createdAt: ago(5) },
        { occasion: "Navratri", createdAt: ago(40) },
        { occasion: "diwali 2026", createdAt: ago(1) },
        { occasion: null, createdAt: ago(0) },
      ]),
    ).toEqual(["diwali 2026", "Navratri"]);
  });

  it("sizes the mini funnel against visits, with a sliver for any", () => {
    expect(funnelWidths({ visits: 0, chats: 0, bookings: 0 })).toEqual({ chats: 0, bookings: 0 });
    expect(funnelWidths({ visits: 200, chats: 50, bookings: 1 })).toEqual({ chats: 25, bookings: 6 });
  });
});

describe("new link", () => {
  it("turns the page choice into a path and back", () => {
    expect(pagePath("home", "career", "kundli")).toBe("/");
    expect(pagePath("services", null, null)).toBe("/services/");
    expect(pagePath("service", "career-consultation", null)).toBe("/services/career-consultation/");
    expect(pagePath("service", null, null)).toBe("/");
    expect(pagePath("tool", null, "panchang")).toBe("/panchang/");
    for (const page of ["/", "/services/", "/services/career-consultation/", "/panchang/"]) {
      const kind = pageKindOf(page);
      expect(pagePath(kind.kind, kind.service, kind.tool)).toBe(page);
    }
    expect(pageKindOf("/about/").kind).toBe("home");
  });

  it("fills in the place's tags, Other's source as typed, and the occasion as a word", () => {
    expect(fieldsFor({ place: "instagram-story", page: "/", lang: "hi", name: " Story ", occasion: "Diwali 2026!", offerCode: "DIWALI" })).toEqual({
      name: "Story",
      place: "instagram-story",
      source: "instagram",
      medium: "social",
      content: "story",
      occasion: "Diwali 2026!",
      campaign: "diwali-2026",
      page: "/",
      lang: "hi",
      offerCode: "DIWALI",
    });
    const other = fieldsFor({ place: "other", otherSource: "Astro Times", page: "/services/", lang: "en", name: "Magazine" });
    expect(other).toMatchObject({ source: "astro-times", medium: null, content: null, occasion: null, campaign: null, offerCode: null });
    expect(fieldsFor({ place: "other", otherSource: "  ", page: "/", lang: "en", name: "x" }).source).toBe("other");
    expect(fieldsFor({ place: "google-listing", page: "/", lang: "en", name: "Google" })).toMatchObject({ source: "google-business", medium: "listing" });
  });

  it("suggests a name from the place and occasion, and knows each place", () => {
    expect(suggestedName("Instagram story", "")).toBe("Instagram story");
    expect(suggestedName("Instagram story", " Diwali 2026 ")).toBe("Instagram story · Diwali 2026");
    expect(placeOf("print").source).toBe("qr");
    expect(placeOf("gone").key).toBe("other");
  });
});

describe("a link's story", () => {
  it("shows a bar a day, or a bar a week past 92 days", () => {
    const days = Array.from({ length: 100 }, (_, index) => ({ day: new Date(Date.UTC(2026, 8, 1 + index)).toISOString().slice(0, 10), visits: 1, chats: index % 2 }));
    expect(storyChart(days.slice(0, 30))).toMatchObject({ unit: "day" });
    expect(storyChart(days.slice(0, 30)).rows).toHaveLength(30);
    const weekly = storyChart(days);
    expect(weekly.unit).toBe("week");
    // 1 Sep 2026 is a Tuesday: its week starts on Monday 31 Aug.
    expect(weekly.rows[0]).toEqual({ bucket: "2026-08-31", values: [6, 3] });
    expect(weekly.rows.reduce((sum, row) => sum + row.values[0]!, 0)).toBe(100);
  });

  it("names pages: home, Consultations, a consultation, a free tool, other", () => {
    const names = { home: "the home page", services: "Consultations", other: "Other", tools: { panchang: "Panchang" } };
    const services = { "career-consultation": "Career consultation" };
    expect(pageNameOf("/en/", names, services)).toBe("the home page");
    expect(pageNameOf("/hi/services/", names, services)).toBe("Consultations");
    expect(pageNameOf("/mr/book/career-consultation/", names, services)).toBe("Career consultation");
    expect(pageNameOf("/en/services/unknown/", names, services)).toBe("unknown");
    expect(pageNameOf("/en/panchang/", names, services)).toBe("Panchang");
    expect(pageNameOf("/en/about/", names, services)).toBe("/about/");
    expect(pageNameOf("other", names, services)).toBe("Other");
  });

  it("says how long ago", () => {
    const words = { now: "just now", minutes: "{count} min ago", hours: "{count}h ago", days: "{count}d ago" };
    expect(agoText(new Date(NOW - 20_000).toISOString(), NOW, words)).toBe("just now");
    expect(agoText(new Date(NOW - 5 * 60_000).toISOString(), NOW, words)).toBe("5 min ago");
    expect(agoText(new Date(NOW - 3 * 3_600_000).toISOString(), NOW, words)).toBe("3h ago");
    expect(agoText(ago(2), NOW, words)).toBe("2d ago");
  });

  it("draws the funnel against visits, with how many stopped at each step", () => {
    expect(storySteps({ visits: 100, looked: 40, chats: 10, bookings: 2 })).toEqual([
      { key: "visits", value: 100, width: 100, left: 60 },
      { key: "looked", value: 40, width: 40, left: 30 },
      { key: "chats", value: 10, width: 10, left: 8 },
      { key: "bookings", value: 2, width: 4, left: 0 },
    ]);
    expect(storySteps({ visits: 0, looked: 0, chats: 0, bookings: 0 }).every((step) => step.width === 0 && step.left === 0)).toBe(true);
    // Chats without looking at consultations first: never a negative "stopped".
    expect(storySteps({ visits: 10, looked: 2, chats: 5, bookings: 0 })[1]!.left).toBe(0);
  });
});
