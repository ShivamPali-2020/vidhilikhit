import { describe, expect, it, vi } from "vitest";
import { getPageContent } from "./get-page-content";

vi.mock("./published", () => ({ publishedChanges: () => ({ meta: { title: "Ignored" } }) }));

describe("page content", () => {
  it("is the page's file, whatever was published from the dashboard before", async () => {
    const about = await getPageContent("about", "en");
    expect(about.meta.title).not.toBe("Ignored");
    expect(about.meta.description.length).toBeGreaterThan(0);
    expect(Object.keys(about.sections).length).toBeGreaterThan(0);
  });
});
