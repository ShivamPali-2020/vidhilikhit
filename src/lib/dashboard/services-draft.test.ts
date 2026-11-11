import { describe, expect, it } from "vitest";
import { servicesConfig } from "@/config/services.config";
import { servicesDoc, servicesFrom, slugFrom, textsDoc, textsFrom } from "./services-draft";

describe("consultation drafts", () => {
  it("save nothing when nothing changed", () => {
    expect(servicesDoc(servicesFrom({}))).toEqual({});
    expect(textsDoc("hi", textsFrom("hi", {}))).toEqual({});
  });

  it("save only what changed, and read back the same", () => {
    const list = servicesFrom({}).map((service) =>
      service.slug === "prasna-analysis" ? { ...service, priceInr: 1799, featured: true } : service.slug === "business-astrology" ? { ...service, hidden: true } : service,
    );
    const doc = servicesDoc(list);
    expect(doc).toEqual({ items: { "prasna-analysis": { priceInr: 1799, featured: true }, "business-astrology": { hidden: true } } });
    expect(servicesFrom(doc)).toEqual(list);
  });

  it("save the order once it differs, and new consultations whole", () => {
    const list = servicesFrom({}).reverse();
    list.push({ slug: "numerology-reading", priceInr: 999, durationMinutes: 20, categories: ["life"], icon: "scroll", asks: "birth", hidden: false });
    const doc = servicesDoc(list);
    expect(doc.order?.[0]).toBe(servicesConfig.at(-1)?.slug);
    expect(doc.items?.["numerology-reading"]).toEqual({ priceInr: 999, durationMinutes: 20, categories: ["life"], icon: "scroll", asks: "birth" });
    expect(servicesFrom(doc).map((service) => service.slug)).toEqual(list.map((service) => service.slug));
  });

  it("keep a turned-off featured flag for a consultation that started featured", () => {
    const list = servicesFrom({}).map((service) => (service.slug === "complete-birth-chart-readings" ? { ...service, featured: false } : service));
    expect(servicesDoc(list)).toEqual({ items: { "complete-birth-chart-readings": { featured: false } } });
  });

  it("save a single consultation's extra questions, and drop them once they're removed", () => {
    const questions = [{ id: "goal", type: "text" as const, label: { en: "Your main goal" }, required: true }];
    const list = servicesFrom({}).map((service) => (service.slug === "career-consultation" ? { ...service, questions } : service));
    const doc = servicesDoc(list);
    expect(doc).toEqual({ items: { "career-consultation": { questions } } });
    expect(servicesFrom(doc).find((service) => service.slug === "career-consultation")?.questions).toEqual(questions);
    const removed = servicesFrom(doc).map((service) => (service.slug === "career-consultation" ? { ...service, questions: [] } : service));
    expect(servicesDoc(removed)).toEqual({});
  });

  it("save words as the smallest change", () => {
    const catalog = textsFrom("en", {});
    const edited = { ...catalog, items: { ...catalog.items, "match-making": { ...catalog.items["match-making"]!, name: "Kundli Milan" } } };
    expect(textsDoc("en", edited)).toEqual({ items: { "match-making": { name: "Kundli Milan" } } });
  });

  it.each([
    ["Numerology Reading", "numerology-reading"],
    ["  Lal Kitab - Remedies! ", "lal-kitab-remedies"],
    ["Vāstu  Śāstra", "vastu-sastra"],
    ["अंक ज्योतिष", ""],
  ])("makes web addresses from names: %s", (name, slug) => {
    expect(slugFrom(name)).toBe(slug);
  });
});
