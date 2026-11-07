import { describe, expect, it } from "vitest";
import { bookingConfig } from "@/config/booking.config";
import { cleanForm, fieldsOf, sectionsOf } from "@/lib/combos/combo";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import type { ComboFormItem } from "@/types";
import { duplicateSection, endIn99, fitsHours, ideaForm, longestStretches, newId, nextTitle, priceAtDiscount, savingPercent } from "./combo-draft";

describe("combo ideas", () => {
  it("make valid forms with unique ids", () => {
    for (const idea of getDashboardContent().services.combo.ideas.list) {
      const form = ideaForm(idea);
      // Nothing is dropped by the rules the backend applies.
      expect(cleanForm(form)).toEqual(form);
      const ids = [...sectionsOf(form).map((section) => section.id), ...fieldsOf(form).map((field) => field.id)];
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("the form builder", () => {
  it("never reuses an id", () => {
    const form: ComboFormItem[] = [{ id: "f-000001", type: "text", label: { en: "Name" }, required: true }];
    let calls = 0;
    // The first try clashes; the second doesn't.
    expect(newId("f", form, () => (calls++ === 0 ? 1 / 36 ** 6 : 2 / 36 ** 6))).toBe("f-000002");
  });

  it("copies a section as the next person, with new ids", () => {
    const form: ComboFormItem[] = [
      { id: "s-a", type: "section", title: { en: "Person 2", mr: "व्यक्ती 2" }, accordion: true, fields: [{ id: "f-a", type: "date", label: { en: "Date of birth" }, required: true }] },
      { id: "f-b", type: "text", label: { en: "Note" }, required: false },
    ];
    const next = duplicateSection(form, "s-a");
    expect(next.map((item) => item.type === "section" && item.title)).toEqual([form[0]!.type === "section" && form[0]!.title, { en: "Person 3", mr: "व्यक्ती 3" }, false]);
    const copy = next[1]!;
    expect(copy.type === "section" && copy.fields[0]!.id).not.toBe("f-a");
    expect(nextTitle("Partner")).toBe("Partner 2");
  });
});

describe("the price helpers", () => {
  it("price below Worth, end in 99, and say the saving", () => {
    expect(priceAtDiscount(12_000, 20)).toBe(9600);
    expect(endIn99(9600)).toBe(9599);
    expect(endIn99(10_000)).toBe(9999);
    expect(endIn99(9999)).toBe(9999);
    expect(savingPercent(12_000, 9599)).toBe(20);
    expect(savingPercent(9000, 9599)).toBe(0);
  });
});

describe("whether a length fits the hours", () => {
  it("counts the open days with a stretch that long", () => {
    const stretches = longestStretches(bookingConfig.hours);
    const { open } = fitsHours(stretches, 30);
    expect(fitsHours(stretches, 30).fits).toBe(open);
    expect(fitsHours(stretches, 24 * 60).fits).toBe(0);
  });
});
