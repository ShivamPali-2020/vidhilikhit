import { describe, expect, it, vi } from "vitest";
import { getReviews } from "./get-catalog";

vi.mock("@/lib/content/published", () => ({
  publishedChanges: (key: string) =>
    key === "reviews"
      ? [
          { id: "r1", name: "Asha P.", text: "Clear and kind guidance.", lang: "mr", service_slug: "career-consultation", place: "Pusad", highlights: ["kind guidance", "Clear"], booked: true },
          { id: "r2", name: "Ravi", text: "He explained everything simply.", lang: "en", service_slug: null, place: null, highlights: [], booked: false },
        ]
      : undefined,
}));

describe("reviews on the site", () => {
  it("are the ones approved in the dashboard once there are any, in their order, with every highlight", () => {
    expect(getReviews()).toEqual([
      { id: "r1", name: "Asha P.", text: "Clear and kind guidance.", lang: "mr", service: "career-consultation", place: "Pusad", highlights: ["kind guidance", "Clear"], booked: true },
      { id: "r2", name: "Ravi", text: "He explained everything simply.", lang: "en", highlights: [] },
    ]);
  });
});
