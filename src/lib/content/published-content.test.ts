import { describe, expect, it } from "vitest";
import { servicesConfig } from "../../config/services.config";
import { baseSiteConfig } from "../../config/site.config";
import { applyServiceChanges } from "../catalog/service-overrides";
import { diffPatch, mergePatch } from "./patch";
import { applySiteSettings, displayPhone } from "./site-settings";

describe("patches", () => {
  const seed = { meta: { title: "Home", description: "Hello" }, sections: { faq: { items: [{ q: "a" }, { q: "b" }] } } };

  it("lay only what changed over the seed; lists are replaced whole", () => {
    expect(mergePatch(seed, { meta: { title: "Welcome" }, sections: { faq: { items: [{ q: "c" }] } } })).toEqual({
      meta: { title: "Welcome", description: "Hello" },
      sections: { faq: { items: [{ q: "c" }] } },
    });
    expect(mergePatch(seed, undefined)).toBe(seed);
    expect(mergePatch(seed, { meta: null })).toEqual(seed);
  });

  it("are the smallest difference, and nothing when nothing changed", () => {
    const edited = { ...seed, meta: { ...seed.meta, description: "Namaste" } };
    expect(diffPatch(seed, edited)).toEqual({ meta: { description: "Namaste" } });
    expect(diffPatch(seed, structuredClone(seed))).toBeUndefined();
    expect(diffPatch(seed, { ...seed, sections: { faq: { items: [{ q: "a" }] } } })).toEqual({ sections: { faq: { items: [{ q: "a" }] } } });
    expect(mergePatch(seed, diffPatch(seed, edited))).toEqual(edited);
  });
});

describe("consultation changes", () => {
  it("change prices and lengths, hide and feature, and reorder", () => {
    const live = applyServiceChanges(servicesConfig, {
      order: ["prasna-analysis", "match-making"],
      items: { "prasna-analysis": { priceInr: 1799, durationMinutes: 20, featured: true }, "business-astrology": { hidden: true } },
    });
    expect(live.slice(0, 3).map((service) => service.slug)).toEqual(["prasna-analysis", "match-making", "complete-birth-chart-readings"]);
    expect(live[0]).toMatchObject({ priceInr: 1799, durationMinutes: 20, featured: true, hidden: false });
    expect(live.find((service) => service.slug === "business-astrology")?.hidden).toBe(true);
    expect(live).toHaveLength(servicesConfig.length);
  });

  it("add a new consultation only when it has everything it needs", () => {
    const live = applyServiceChanges(servicesConfig, {
      items: {
        "numerology-reading": { priceInr: 999, durationMinutes: 20, categories: ["life"], icon: "scroll", asks: "birth" },
        "half-done": { priceInr: 500 },
      },
    });
    expect(live.at(-1)).toEqual({ slug: "numerology-reading", priceInr: 999, durationMinutes: 20, categories: ["life"], icon: "scroll", asks: "birth", hidden: false });
    expect(live.some((service) => service.slug === "half-done")).toBe(false);
  });

  it("ignore anything that doesn't make sense", () => {
    const live = applyServiceChanges(servicesConfig, {
      order: ["../etc", 7],
      items: {
        "prasna-analysis": { priceInr: -5, durationMinutes: 1000, categories: ["astral"], icon: "rocket", asks: "anything", hidden: "yes" },
        "Bad Slug": { priceInr: 10, durationMinutes: 10, categories: ["life"], icon: "gem", asks: "birth" },
      },
    });
    expect(live.find((service) => service.slug === "prasna-analysis")).toEqual({ ...servicesConfig.find((service) => service.slug === "prasna-analysis"), hidden: false });
    expect(live.map((service) => service.slug)).toEqual(servicesConfig.map((service) => service.slug));
    expect(applyServiceChanges(servicesConfig, "nonsense")).toHaveLength(servicesConfig.length);
  });
});

describe("business details", () => {
  it("replace the contact details and social profiles", () => {
    const site = applySiteSettings(baseSiteConfig, {
      contact: { phone: "+919876543210", whatsapp: "+919812345678", email: "hello@vidhilikhit.in", address: { street: "Main Road" } },
      social: [{ platform: "instagram", url: "https://instagram.com/vidhilikhit" }],
    });
    expect(site.contact).toMatchObject({ phoneE164: "+919876543210", phoneDisplay: "+91 98765 43210", whatsapp: "919812345678", email: "hello@vidhilikhit.in" });
    expect(site.contact.address).toEqual({ ...baseSiteConfig.contact.address, street: "Main Road" });
    expect(site.social).toEqual([{ platform: "instagram", url: "https://instagram.com/vidhilikhit" }]);
    expect(site.name).toBe(baseSiteConfig.name);
  });

  it("keep the seed wherever a change doesn't make sense", () => {
    const site = applySiteSettings(baseSiteConfig, {
      contact: { phone: "12345", whatsapp: "call me", email: "not-an-email", address: { city: "" } },
      social: [{ platform: "myspace", url: "https://myspace.com/x" }, { platform: "x", url: "javascript:alert(1)" }],
    });
    expect(site.contact).toEqual(baseSiteConfig.contact);
    expect(site.social).toEqual([]);
    expect(applySiteSettings(baseSiteConfig, null)).toBe(baseSiteConfig);
  });

  it("shows phone numbers as the dashboard formatted them, or readably", () => {
    const shown = (contact: object) => applySiteSettings(baseSiteConfig, { contact }).contact.phoneDisplay;
    expect(shown({ phone: "+447700900123", phoneDisplay: "+44 7700 900123" })).toBe("+44 7700 900123");
    expect(shown({ phone: "+447700900123", phoneDisplay: "+44 1234 567890" })).toBe("+447700900123");
    expect(displayPhone("+918329559951")).toBe("+91 83295 59951");
  });
});
