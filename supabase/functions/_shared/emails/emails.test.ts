import { describe, expect, it } from "vitest";
import { siteConfig } from "../../../../src/config/site.config";
import { EMAIL_BRAND, escapeHtml } from "./brand.ts";
import { WELCOME_COPY } from "./welcome-copy.ts";
import { welcomeEmail } from "./welcome-email.ts";

describe("welcome email", () => {
  const base = { email: "asha@example.com", siteUrl: "https://vidhilikhit.example" };

  it("greets by first name in every language, with links to that language's pages", () => {
    for (const locale of ["en", "hi", "mr"] as const) {
      const email = welcomeEmail({ ...base, firstName: "Asha", locale });
      expect(email.subject).toContain("Asha");
      expect(email.html).toContain(`lang="${locale}"`);
      expect(email.html).toContain(`https://vidhilikhit.example/${locale}/account/`);
      expect(email.html).toContain("https://vidhilikhit.example/email/mandala-gold.png");
      expect(email.text).toContain(`https://vidhilikhit.example/${locale}/kundli/`);
    }
  });

  it("works without a name", () => {
    const email = welcomeEmail({ ...base, firstName: " ", locale: "en" });
    expect(email.subject).toBe(WELCOME_COPY.en.subjectNoName);
    expect(email.html).toContain(">Namaste</h1>");
  });

  it("never lets a name or email inject HTML", () => {
    const email = welcomeEmail({ firstName: "<b>Asha</b>", email: "a\"<x>@example.com", locale: "en", siteUrl: base.siteUrl });
    expect(email.html).not.toContain("<b>Asha</b>");
    expect(email.html).toContain(escapeHtml("<b>Asha</b>"));
    expect(email.html).not.toContain('a"<x>@');
  });

  it("has the same three tools in every language", () => {
    const paths = (locale: keyof typeof WELCOME_COPY) => WELCOME_COPY[locale].tools.map((tool) => tool.path);
    expect(paths("hi")).toEqual(paths("en"));
    expect(paths("mr")).toEqual(paths("en"));
  });

  it("uses the site's WhatsApp number", () => {
    expect(EMAIL_BRAND.whatsapp).toBe(siteConfig.contact.whatsapp);
  });
});
