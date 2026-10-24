import { describe, expect, it } from "vitest";
import { alternatePaths, localizedHref, switchLocaleInPath } from "./paths";

describe("localizedHref", () => {
  it("adds the language to site paths", () => {
    expect(localizedHref("hi", "/")).toBe("/hi/");
    expect(localizedHref("mr", "/kundli/")).toBe("/mr/kundli/");
  });

  it("leaves anchors and external links alone", () => {
    expect(localizedHref("hi", "#contact")).toBe("#contact");
    expect(localizedHref("hi", "tel:+918329559951")).toBe("tel:+918329559951");
    expect(localizedHref("hi", "https://wa.me/918329559951")).toBe("https://wa.me/918329559951");
  });
});

describe("switchLocaleInPath", () => {
  it("swaps the language and keeps the page", () => {
    expect(switchLocaleInPath("/en/", "hi")).toBe("/hi/");
    expect(switchLocaleInPath("/en/kundli/", "mr")).toBe("/mr/kundli/");
  });

  it("adds a language to paths without one", () => {
    expect(switchLocaleInPath("/", "mr")).toBe("/mr/");
  });
});

describe("alternatePaths", () => {
  it("lists the page in every language", () => {
    expect(alternatePaths("/kundli/")).toEqual({ en: "/en/kundli/", hi: "/hi/kundli/", mr: "/mr/kundli/" });
  });
});
