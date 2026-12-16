import { describe, expect, it } from "vitest";
import { arrival } from "../insights/visits";
import { campaignWord, emailLinkId, emailTags, linkUrl, taggedLink } from "./links";

const HOST = "vidhilikhit.in";
const TAGS = { source: "email", medium: "email", campaign: "diwali-offers", id: "em-1a2b3c4d" };

describe("tagged links", () => {
  it("adds the tags to links to our website only", () => {
    expect(taggedLink("https://vidhilikhit.in/en/services/", TAGS, HOST)).toBe(
      "https://vidhilikhit.in/en/services/?utm_source=email&utm_medium=email&utm_campaign=diwali-offers&utm_id=em-1a2b3c4d",
    );
    expect(taggedLink("https://www.vidhilikhit.in/hi/?code=DIWALI#offers", TAGS, HOST)).toBe(
      "https://www.vidhilikhit.in/hi/?code=DIWALI&utm_source=email&utm_medium=email&utm_campaign=diwali-offers&utm_id=em-1a2b3c4d#offers",
    );
    expect(taggedLink("https://youtube.com/@vidhilikhit", TAGS, HOST)).toBe("https://youtube.com/@vidhilikhit");
    expect(taggedLink("mailto:hello@vidhilikhit.in", TAGS, HOST)).toBe("mailto:hello@vidhilikhit.in");
    expect(taggedLink("not a link", TAGS, HOST)).toBe("not a link");
    expect(taggedLink("https://vidhilikhit.in/en/", TAGS, "")).toBe("https://vidhilikhit.in/en/");
  });

  it("leaves a link tagged by hand as it is", () => {
    const own = "https://vidhilikhit.in/en/?utm_source=instagram&utm_id=k7m2qd";
    expect(taggedLink(own, TAGS, HOST)).toBe(own);
  });

  it("gives each email campaign its link ID and campaign word, which the website reads back", () => {
    expect(emailLinkId("1A2B3C4D-5e6f-4a7b-8c9d-0e1f2a3b4c5d")).toBe("em-1a2b3c4d");
    expect(campaignWord("Diwali offers, {name}!")).toBe("diwali-offers");
    expect(campaignWord("दिवाली ऑफर")).toBe("email");
    const tags = emailTags({ id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", subject: "Navratri blessings" });
    const link = new URL(taggedLink("https://vidhilikhit.in/en/", tags, HOST));
    expect(arrival(link.search, "", HOST)).toEqual({ source: "email", medium: "email", campaign: "navratri-blessings", content: null, link: "em-1a2b3c4d", tagged: true });
  });

  it("builds a saved link's address, which the website reads back with its offer code kept", () => {
    const link = { id: "k7m2qd", source: "instagram", medium: "social", content: "story", campaign: "diwali-2026", page: "/services/career-consultation/", lang: "hi" as const, offerCode: "DIWALI" };
    const url = linkUrl(link, "https://vidhilikhit.in");
    expect(url).toBe(
      "https://vidhilikhit.in/hi/services/career-consultation/?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026&utm_content=story&utm_id=k7m2qd&code=DIWALI",
    );
    const parsed = new URL(url);
    expect(arrival(parsed.search, "", HOST)).toEqual({ source: "instagram", medium: "social", campaign: "diwali-2026", content: "story", link: "k7m2qd", tagged: true });
    expect(linkUrl({ ...link, medium: null, content: null, campaign: null, offerCode: null, page: "/", lang: "en" }, "https://vidhilikhit.in")).toBe(
      "https://vidhilikhit.in/en/?utm_source=instagram&utm_id=k7m2qd",
    );
  });
});
