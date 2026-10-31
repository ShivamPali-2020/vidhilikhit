import { describe, expect, it } from "vitest";
import { z } from "zod";
import { heroSchema } from "@/components/section/hero/hero.schema";
import { legalSchema } from "@/components/section/legal/legal.schema";
import { applyLayout } from "@/lib/content/page-layout";
import { layoutKey, pageKey } from "@/lib/content/page-seeds";
import { blankLike, changedWords, childSchema, humanize, kindOf, limitsOf, problemsOf } from "./page-form";

const sections = [
  { id: "hero", type: "hero", enabled: true },
  { id: "faq", type: "faq", enabled: true },
  { id: "ask", type: "final-cta", enabled: true },
] as const;

describe("page layout", () => {
  it("reorders and hides only the page's own sections", () => {
    const laid = applyLayout([...sections], { order: ["ask", "ghost", "hero"], hidden: ["faq", "ghost"] });
    expect(laid.map((section) => [section.id, section.enabled])).toEqual([
      ["ask", true],
      ["hero", true],
      ["faq", false],
    ]);
    expect(applyLayout([...sections], null)).toEqual(sections);
  });

  it("names pages in content store keys with hyphens", () => {
    expect(pageKey("kundliMatching", "mr")).toBe("page:kundli-matching:mr");
    expect(layoutKey("home")).toBe("layout:home");
  });
});

describe("page form", () => {
  it("picks a field for each value from its schema; codes stay hidden", () => {
    expect(kindOf(childSchema(heroSchema, "title"), "title", "Hello")).toBe("text");
    expect(kindOf(childSchema(heroSchema, "subtitle"), "subtitle", "x")).toBe("longtext");
    expect(kindOf(childSchema(heroSchema, "primaryCta"), "primaryCta", {})).toBe("group");
    expect(kindOf(childSchema(childSchema(heroSchema, "primaryCta"), "href"), "href", "/kundli/")).toBe("link");
    expect(kindOf(childSchema(heroSchema, "stats"), "stats", [])).toBe("groups");
    expect(kindOf(childSchema(legalSchema, "updated"), "updated", "2026-10-31")).toBe("date");
    expect(kindOf(z.enum(["kundli", "milan"]), "tool", "kundli")).toBe("hidden");
    expect(kindOf(z.string(), "src", "/images/x.webp")).toBe("hidden");
    expect(kindOf(z.boolean(), "showFilters", true)).toBe("boolean");
  });

  it("reads list and length limits", () => {
    expect(limitsOf(childSchema(heroSchema, "stats"))).toEqual({ max: 4 });
    expect(limitsOf(z.string().min(1).max(200))).toEqual({ min: 1, max: 200 });
  });

  it("makes blank items shaped like the others, keeping codes", () => {
    expect(blankLike({ icon: "choose", title: "Choose", text: "Pick one", tags: ["a", "b"] })).toEqual({ icon: "choose", title: "", text: "", tags: [""] });
  });

  it("lists the words that changed, leaving templates out", () => {
    const words = changedWords(
      { title: "Let the stars guide you", greeting: "Namaste, {name}", items: [{ q: "A?" }, { q: "B?" }] },
      { title: "Let the stars lead you", greeting: "Hello, {name}", items: [{ q: "A?" }, { q: "Be?" }, { q: "New" }] },
    );
    expect([...words]).toEqual([
      ["Let the stars guide you", "Let the stars lead you"],
      ["B?", "Be?"],
    ]);
  });

  it("finds problems by path", () => {
    const problems = problemsOf(heroSchema, { title: "", subtitle: "x", primaryCta: { label: "Go", href: "kundli" } }, ["sections", "hero"]);
    expect([...problems.keys()].sort()).toEqual(["sections.hero.primaryCta.href", "sections.hero.title"]);
  });

  it("spells out keys without a friendly name", () => {
    expect(humanize("specialitiesLabel")).toBe("Specialities label");
  });
});
