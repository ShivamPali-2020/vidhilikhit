import { describe, expect, it, vi } from "vitest";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { siteConfig } from "@/config/site.config";
import { getSingleServices } from "@/lib/catalog/get-catalog";
import { formatInr } from "@/lib/format";
import { buildLlmsTxt } from "./llms";

/** `/llms.txt` and `/llms-full.txt` (docs/seo/SKILL.md → AI search): built from the site's own config and words. */

vi.mock("@/config/env", () => ({ getPublicEnv: () => ({ siteUrl: "https://vidhilikhit.in" }) }));

describe("llms.txt", () => {
  it("introduces the practice and links every consultation with its price, the tools, Rashifal and the policies", async () => {
    const text = await buildLlmsTxt(false);
    expect(text.startsWith(`# ${siteConfig.name} by ${siteConfig.practice}\n\n> `)).toBe(true);
    for (const service of getSingleServices("en")) {
      expect(text).toContain(`- [${service.name}](https://vidhilikhit.in/en/services/${service.slug}/)`);
      expect(text).toContain(formatInr(service.priceInr, "en"));
    }
    for (const path of ["/en/kundli/", "/en/kundli-matching/", "/en/manglik-dosha/", "/en/panchang/", "/en/horoscope/", "/en/refund-policy/"]) {
      expect(text).toContain(`(https://vidhilikhit.in${path})`);
    }
    expect(text).toContain("https://vidhilikhit.in/en/horoscope/{period}/{rashi}/");
    for (const year of rashifalYears) expect(text).toContain(`https://vidhilikhit.in/en/horoscope/${year}/{rashi}/`);
    expect(text).toContain("tula (Libra)");
    expect(text).toContain(siteConfig.contact.phoneDisplay);
    expect(text).toContain("https://vidhilikhit.in/llms-full.txt");
    expect(text).not.toMatch(/\{(?!period\}|rashi\})\w+\}/);
  });

  it("has a full version with each consultation, the questions and the policies in full", async () => {
    const text = await buildLlmsTxt(true);
    const [first] = getSingleServices("en");
    expect(text).toContain(`### ${first?.name}`);
    expect(text).toContain(first?.description[0]);
    expect(text).toContain("### What is Vedic astrology?");
    expect(text).toContain("#### Requests and confirmation");
    expect(text).not.toContain("llms-full.txt");
    // Each question once, though several pages ask it.
    const questions = text.split("\n").filter((line) => line.startsWith("### ") && line.endsWith("?"));
    expect(new Set(questions).size).toBe(questions.length);
  });
});
