import { describe, expect, it, vi } from "vitest";
import { getPageContent } from "./get-page-content";

vi.mock("./published", () => ({
  publishedChanges: (key: string) =>
    key === "page:about:en" ? { meta: { title: "About Siddhesh" } } : key === "page:contact:hi" ? { meta: { description: "" } } : undefined,
}));

describe("page content", () => {
  it("lays published changes over the seed file", async () => {
    const about = await getPageContent("about", "en");
    expect(about.meta.title).toBe("About Siddhesh");
    expect(about.meta.description.length).toBeGreaterThan(0);
    expect(Object.keys(about.sections).length).toBeGreaterThan(0);
  });

  it("refuses published changes that break the page (the build fails, the live site stays)", async () => {
    await expect(getPageContent("contact", "hi")).rejects.toThrow(/page:contact:hi/);
  });
});
