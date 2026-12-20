import { describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site.config";
import ui from "@/content/en/ui.json";
import hiUi from "@/content/hi/ui.json";
import type { BirthDetails } from "@/types";
import { askMessage, birthDetailsText, canShowNudge, formatScore, milanAskLabel, NUDGE_CLOSED_MS, NUDGE_EVERY_MS, NUDGE_TAPPED_MS, nudgeAfter, nudgeKey, pdfAsk, readNudgeMemory, serviceSlugOf } from "./nudges";

const words = ui.tools.ask;
const asha: BirthDetails = {
  name: "Asha",
  date: "1990-08-15",
  time: "10:00",
  place: { name: "Pune, Maharashtra, India", latitude: 18.52, longitude: 73.86, timeZone: "Asia/Kolkata" },
};

/** The message a WhatsApp link opens. */
const textOf = (href: string) => new URL(href).searchParams.get("text");

describe("birthDetailsText", () => {
  it("joins the name, date, time and place", () => {
    expect(birthDetailsText(asha, "en")).toBe("Asha, 15 August 1990, 10:00, Pune, Maharashtra, India");
  });

  it("leaves out a blank name", () => {
    expect(birthDetailsText({ ...asha, name: "  " }, "en")).toBe("15 August 1990, 10:00, Pune, Maharashtra, India");
  });
});

describe("askMessage", () => {
  it("puts one birth-details line per person under what it asks", () => {
    const ravi = { ...asha, name: "Ravi", date: "1988-01-02" };
    expect(askMessage(words, "What does it mean?", [asha, ravi], "en").split("\n")).toEqual([
      "What does it mean?",
      "Birth details: Asha, 15 August 1990, 10:00, Pune, Maharashtra, India",
      "Birth details: Ravi, 2 January 1988, 10:00, Pune, Maharashtra, India",
    ]);
  });

  it("is just the question with no births (Panchang)", () => {
    expect(askMessage(words, "Muhurta?", [], "en")).toBe("Muhurta?");
  });
});

describe("milanAskLabel", () => {
  it("words the nudge by the verdict", () => {
    expect(milanAskLabel(words, { verdict: "low", total: 12 })).toBe(words.milan.low);
    expect(milanAskLabel(words, { verdict: "average", total: 21.5 })).toBe("Ask Siddhesh what 21.5 of 36 means for you two");
    expect(milanAskLabel(words, { verdict: "good", total: 30 })).toBe(words.milan.good);
  });
});

describe("formatScore", () => {
  it("drops a whole score's .0 and keeps a half", () => {
    expect(formatScore(24)).toBe("24");
    expect(formatScore(24.5)).toBe("24.5");
  });
});

describe("serviceSlugOf", () => {
  it("reads a consultation's slug from its page link", () => {
    expect(serviceSlugOf("/services/match-making/")).toBe("match-making");
  });

  it("is null for anything else", () => {
    expect(serviceSlugOf("/services/")).toBeNull();
    expect(serviceSlugOf("/contact/")).toBeNull();
    expect(serviceSlugOf("/services/match-making")).toBeNull();
  });
});

describe("pdfAsk", () => {
  it("opens WhatsApp with the tool and the website code, and says the phone number", () => {
    const ask = pdfAsk(ui.tools.pdf, "kundli", "VL-7K2QM8");
    expect(ask.href.startsWith(`https://wa.me/${siteConfig.contact.whatsapp}?text=`)).toBe(true);
    expect(textOf(ask.href)).toBe("Namaste! I have a question about my Kundli PDF.\nWebsite code: VL-7K2QM8");
    expect(ask.line).toBe(`Questions? Scan the code above, or WhatsApp ${siteConfig.contact.phoneDisplay}`);
  });

  it("leaves out the code when the browser has none", () => {
    expect(textOf(pdfAsk(ui.tools.pdf, "milan", null).href)).toBe("Namaste! I have a question about my Kundli Milan PDF.");
  });

  it("keeps the QR's message in Latin letters in Hindi (a scannable code) while the line is translated", () => {
    const ask = pdfAsk(hiUi.tools.pdf, "panchang", "VL-7K2QM8");
    expect(textOf(ask.href)).toMatch(/^[\x20-\x7e\n]+$/);
    expect(ask.line).not.toBe(pdfAsk(ui.tools.pdf, "panchang", null).line);
  });
});

describe("the corner card's memory", () => {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  const now = Date.UTC(2026, 11, 19);

  it("shows each card at most once a day", () => {
    expect(canShowNudge({}, "kundli", now)).toBe(true);
    const shown = nudgeAfter({}, "kundli", "shown", now);
    expect(canShowNudge(shown, "kundli", now + 23 * HOUR)).toBe(false);
    expect(canShowNudge(shown, "kundli", now + DAY)).toBe(true);
    expect(NUDGE_EVERY_MS).toBe(DAY);
  });

  it("counts every tool, and every rashi, on its own", () => {
    const shown = nudgeAfter(nudgeAfter({}, "kundli", "shown", now), nudgeKey("rashifal", "tula"), "shown", now);
    expect(canShowNudge(shown, "kundli", now + HOUR)).toBe(false);
    expect(canShowNudge(shown, "milan", now + HOUR)).toBe(true);
    expect(canShowNudge(shown, "rashifal:tula", now + HOUR)).toBe(false);
    expect(canShowNudge(shown, nudgeKey("rashifal", "mesh"), now + HOUR)).toBe(true);
    expect(nudgeKey("manglik")).toBe("manglik");
  });

  it("keeps a closed card away 3 days and a tapped one 30, for that card only", () => {
    const closed = nudgeAfter(nudgeAfter({}, "milan", "shown", now), "milan", "closed", now);
    expect(canShowNudge(closed, "milan", now + 3 * DAY - HOUR)).toBe(false);
    expect(canShowNudge(closed, "milan", now + 3 * DAY)).toBe(true);
    expect(canShowNudge(closed, "kundli", now + HOUR)).toBe(true);

    const tapped = nudgeAfter({}, "panchang", "tapped", now);
    expect(canShowNudge(tapped, "panchang", now + 29 * DAY)).toBe(false);
    expect(canShowNudge(tapped, "panchang", now + 30 * DAY)).toBe(true);
    // Closing it later never shortens the 30 days.
    expect(nudgeAfter(tapped, "panchang", "closed", now + DAY).panchang!.quietUntil).toBe(now + NUDGE_TAPPED_MS);
    expect(NUDGE_CLOSED_MS).toBe(3 * DAY);
  });

  it("reads what was stored, ignoring anything broken and the old single-card form", () => {
    expect(readNudgeMemory(JSON.stringify({ kundli: { shown: 5, quietUntil: 9 }, "rashifal:tula": { shown: 7 } }))).toEqual({
      kundli: { shown: 5, quietUntil: 9 },
      "rashifal:tula": { shown: 7 },
    });
    expect(readNudgeMemory(JSON.stringify({ kundli: { shown: "soon" }, milan: 4 }))).toEqual({});
    expect(readNudgeMemory(JSON.stringify({ shown: 5, quietUntil: 9 }))).toEqual({});
    expect(readNudgeMemory("{oops")).toEqual({});
    expect(readNudgeMemory(null)).toEqual({});
    expect(readNudgeMemory("[1]")).toEqual({});
  });
});
