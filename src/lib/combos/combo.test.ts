import { describe, expect, it } from "vitest";
import { servicesConfig } from "@/config/services.config";
import { applyServiceChanges } from "@/lib/catalog/service-overrides";
import type { ComboFormItem } from "@/types";
import { answerRows, checkAnswers, cleanCombo, cleanForm, comboRefund, comboSaving, fieldsOf, wordsIn } from "./combo";

const form: ComboFormItem[] = [
  { id: "dob", type: "date", label: { en: "Date of birth", mr: "जन्मतारीख" }, required: true },
  { id: "note", type: "textarea", label: { en: "Anything else?" }, required: false },
  {
    id: "p2",
    type: "section",
    title: { en: "Person 2" },
    accordion: true,
    fields: [
      { id: "p2-time", type: "time", label: { en: "Time of birth" }, required: true },
      { id: "p2-place", type: "location", label: { en: "Birth place" }, required: false },
    ],
  },
];
const pusad = { name: "Pusad", latitude: 19.91, longitude: 77.57, timeZone: "Asia/Kolkata" };

describe("a combo's form", () => {
  it("keeps only fields and sections that make sense, with unique ids", () => {
    const cleaned = cleanForm([
      ...form,
      { id: "dob", type: "text", label: { en: "Again" }, required: true },
      { id: "bad id!", type: "text", label: { en: "Bad" } },
      { id: "colour", type: "dropdown", label: { en: "Colour" } },
      { id: "empty", type: "text", label: { en: "  " } },
    ]);
    expect(cleaned).toEqual(form);
    expect(fieldsOf(cleaned).map((field) => field.id)).toEqual(["dob", "note", "p2-time", "p2-place"]);
  });

  it("holds at most 20 fields", () => {
    const many = Array.from({ length: 25 }, (_, index) => ({ id: `f${index}`, type: "text", label: { en: `Q${index}` }, required: false }));
    expect(cleanForm(many)).toHaveLength(20);
  });

  it("shows each language's words, English where one is empty", () => {
    expect(wordsIn({ en: "Date of birth", mr: "जन्मतारीख" }, "mr")).toBe("जन्मतारीख");
    expect(wordsIn({ en: "Date of birth", mr: "जन्मतारीख" }, "hi")).toBe("Date of birth");
  });
});

describe("a combo's answers", () => {
  it("asks for the required ones and keeps only the form's own, each the right kind", () => {
    expect(checkAnswers(form, { dob: "1990-05-12", "p2-time": "06:45", "p2-place": pusad, other: "x" })).toEqual({
      ok: true,
      answers: { dob: "1990-05-12", "p2-time": "06:45", "p2-place": pusad },
      missing: [],
      invalid: [],
    });
    expect(checkAnswers(form, { dob: "1990-02-30", note: "  " })).toMatchObject({ ok: false, missing: ["p2-time"], invalid: ["dob"] });
    expect(checkAnswers(form, { "p2-place": { name: "Nowhere" } }).invalid).toEqual(["p2-place"]);
    expect(checkAnswers(form, { note: "x".repeat(2001) }).invalid).toEqual(["note"]);
  });

  it("lets Siddhesh's New booking leave required ones empty", () => {
    expect(checkAnswers(form, {}, { requireAll: false }).ok).toBe(true);
  });

  it("reads as rows under their sections, in the form's order", () => {
    expect(answerRows(form, { "p2-place": pusad, dob: "1990-05-12", "p2-time": "14:30" }, "en")).toEqual([
      { section: null, label: "Date of birth", value: "12 May 1990" },
      { section: "Person 2", label: "Time of birth", value: "2:30 pm" },
      { section: "Person 2", label: "Birth place", value: "Pusad" },
    ]);
  });
});

describe("a combo", () => {
  it("needs 2 to 10 consultations; Worth and the ribbon are optional", () => {
    expect(cleanCombo({ consultations: 1, form })).toBeNull();
    expect(cleanCombo({ consultations: 3, form, worthInr: 12000, ribbon: { en: "Most loved" } })).toEqual({ consultations: 3, form, worthInr: 12000, ribbon: { en: "Most loved" } });
    expect(cleanCombo({ consultations: 3, form: "x", worthInr: -5 })).toEqual({ consultations: 3, form: [] });
  });

  it("saves only when Worth is above the price", () => {
    expect(comboSaving({ worthInr: 12000 }, 9999)).toBe(2001);
    expect(comboSaving({ worthInr: 9000 }, 9999)).toBe(0);
    expect(comboSaving({}, 9999)).toBe(0);
  });

  it("suggests a refund split evenly by consultation, never more than what's left", () => {
    expect(comboRefund(999_900, 3, 1, 999_900)).toBe(333_300);
    expect(comboRefund(999_900, 3, 3, 999_900)).toBe(999_900);
    expect(comboRefund(999_900, 3, 2, 400_000)).toBe(400_000);
    expect(comboRefund(0, 3, 1, 0)).toBe(0);
  });

  it("is added in the dashboard only: the seed's consultations never become combos", () => {
    const live = applyServiceChanges(servicesConfig, {
      items: {
        "family-pack": { priceInr: 9999, durationMinutes: 75, categories: ["life"], icon: "chart", combo: { consultations: 3, form } },
        "career-consultation": { combo: { consultations: 2, form } },
      },
    });
    expect(live.find((service) => service.slug === "family-pack")).toMatchObject({ combo: { consultations: 3 }, asks: "question" });
    expect(live.find((service) => service.slug === "career-consultation")?.combo).toBeUndefined();
  });
});
