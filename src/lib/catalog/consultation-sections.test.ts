import { describe, expect, it } from "vitest";
import { sectionLayout } from "./consultation-sections";

describe("the Consultations page bands", () => {
  it("shows a band only when it has items", () => {
    const layout = sectionLayout({ singles: 5, combos: 0, plans: 0 });
    expect(layout).toMatchObject({ showSingles: true, showCombos: false, showPlans: false });
  });

  it("labels the singles only when another band is beside them", () => {
    expect(sectionLayout({ singles: 5, combos: 0, plans: 0 }).labelSingles).toBe(false);
    expect(sectionLayout({ singles: 5, combos: 2, plans: 0 }).labelSingles).toBe(true);
    expect(sectionLayout({ singles: 5, combos: 0, plans: 1 }).labelSingles).toBe(true);
  });

  it("shows all three bands when all are present", () => {
    expect(sectionLayout({ singles: 5, combos: 2, plans: 3 })).toEqual({ showSingles: true, showCombos: true, showPlans: true, labelSingles: true });
  });

  it("hides the singles band when there are none", () => {
    expect(sectionLayout({ singles: 0, combos: 2, plans: 0 })).toMatchObject({ showSingles: false, labelSingles: false });
  });
});
