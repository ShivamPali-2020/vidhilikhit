import { describe, expect, it } from "vitest";
import { humanize } from "@/lib/dashboard/pages";
import { applyLayout } from "./page-layout";
import { layoutKey } from "./page-seeds";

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

  it("names pages in content store keys with hyphens, and sections without a name in words", () => {
    expect(layoutKey("kundliMatching")).toBe("layout:kundli-matching");
    expect(humanize("finalCta")).toBe("Final cta");
  });
});
