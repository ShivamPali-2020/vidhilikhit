import { describe, expect, it } from "vitest";
import contactEn from "@/content/en/contact.json";
import homeEn from "@/content/en/home.json";
import privacyEn from "@/content/en/privacy.json";
import termsEn from "@/content/en/terms.json";
import { baseSiteConfig } from "./site.config";

/**
 * The payment gateway's website check looks for the firm and the astrologer's full name,
 * so they must stay spelled exactly like this.
 */
describe("business details", () => {
  it("uses the firm's name and the astrologer's full name", () => {
    expect(baseSiteConfig.practice).toBe("Nakshatra Astrology");
    expect(baseSiteConfig.astrologer.fullName).toBe("Siddhesh Sharad Joshi");
  });

  it("names the firm and astrologer in the policies, contact page and Meet section", () => {
    const whoWeAre = JSON.stringify(privacyEn.sections.policy.sections[0]);
    expect(whoWeAre).toContain("Nakshatra Astrology");
    expect(whoWeAre).toContain("Siddhesh Sharad Joshi");
    expect(termsEn.sections.policy.intro).toContain("Nakshatra Astrology (astrologer: Siddhesh Sharad Joshi)");
    expect(contactEn.sections.reach.business.astrologerLabel).toBe("Astrologer");
    expect(homeEn.sections["meet-siddhesh"].title).toBe("Siddhesh Sharad Joshi");
  });
});
