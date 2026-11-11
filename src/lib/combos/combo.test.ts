import { describe, expect, it } from "vitest";
import { servicesConfig } from "@/config/services.config";
import { applyServiceChanges } from "@/lib/catalog/service-overrides";
import type { ComboConfig, ComboFormItem } from "@/types";
import { answerRows, checkAnswers, cleanCombo, cleanForm, comboRefund, comboSaving, comboWorth, fieldsOf, questionsOf, withComboWorth, wordsIn } from "./combo";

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

describe("a combo's parts and Worth", () => {
  const services = [
    { slug: "birth-chart", priceInr: 3299 },
    { slug: "career", priceInr: 2499 },
    { slug: "secret", priceInr: 999, hidden: true },
    { slug: "family-pack", priceInr: 4999, combo: { consultations: 2, form: [] } },
  ];

  it("keeps parts as unique slugs, at most ten", () => {
    expect(cleanCombo({ consultations: 2, form: [], parts: ["birth-chart", "career", "birth-chart", "Bad Slug", 7] })?.parts).toEqual(["birth-chart", "career"]);
    expect(cleanCombo({ consultations: 2, form: [], parts: Array.from({ length: 14 }, (_, index) => `s${index}`) })?.parts).toHaveLength(10);
    expect(cleanCombo({ consultations: 2, form: [], parts: [] })).not.toHaveProperty("parts");
  });

  it("adds up the shown single parts' prices, else uses the typed Worth", () => {
    expect(comboWorth({ parts: ["birth-chart", "career"], worthInr: 100 }, services)).toBe(5798);
    // Hidden singles, combos and unknown slugs never count.
    expect(comboWorth({ parts: ["birth-chart", "secret", "family-pack", "gone"] }, services)).toBe(3299);
    expect(comboWorth({ parts: ["gone"], worthInr: 6000 }, services)).toBe(6000);
    expect(comboWorth({}, services)).toBeUndefined();
  });

  it("follows the parts' prices on the catalog", () => {
    const list: { slug: string; priceInr: number; hidden?: boolean; combo?: ComboConfig }[] = [
      ...services,
      { slug: "pack", priceInr: 4999, combo: { consultations: 2, parts: ["birth-chart", "career"], worthInr: 1, form: [] } },
    ];
    const pack = withComboWorth(list).find((service) => service.slug === "pack");
    expect(pack?.combo?.worthInr).toBe(5798);
    expect(comboSaving(pack?.combo ?? {}, pack?.priceInr ?? 0)).toBe(799);
    // Nothing else changes.
    expect(withComboWorth(list)[0]).toBe(list[0]);
  });
});

describe("a single consultation's extra questions", () => {
  it("are kept on the seed's consultations and new ones, never on combos", () => {
    const question = [{ id: "goal", type: "text", label: { en: "Your main goal" }, required: true }];
    const live = applyServiceChanges(servicesConfig, {
      items: {
        "career-consultation": { questions: question },
        pack: { priceInr: 4999, durationMinutes: 60, categories: ["life"], icon: "chart", combo: { consultations: 2, form: [] }, questions: question },
      },
    });
    expect(live.find((service) => service.slug === "career-consultation")?.questions).toEqual(question);
    expect(live.find((service) => service.slug === "pack")).not.toHaveProperty("questions");
  });

  it("an empty list removes them", () => {
    const live = applyServiceChanges(servicesConfig, { items: { "career-consultation": { questions: [] } } });
    expect(live.find((service) => service.slug === "career-consultation")).not.toHaveProperty("questions");
  });

  it("a booking's copy reads back, or null when there are none", () => {
    expect(questionsOf([{ id: "goal", type: "text", label: { en: "Goal" }, required: false }])).toHaveLength(1);
    expect(questionsOf([])).toBeNull();
    expect(questionsOf(null)).toBeNull();
  });
});
