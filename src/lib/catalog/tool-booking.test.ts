import { describe, expect, it } from "vitest";
import ui from "@/content/en/ui.json";
import { serviceBookingHref } from "@/lib/booking";
import type { UiDictionary } from "@/types";
import { getService } from "./get-catalog";
import { toolBooking } from "./tool-booking";

const dict = ui as UiDictionary;

describe("toolBooking", () => {
  it("books the consultation a tool's card names, the way the site books it", () => {
    const service = getService("en", "match-making");
    expect(service).toBeDefined();
    const booking = toolBooking("/services/match-making/", "en", dict);
    expect(booking?.href).toBe(serviceBookingHref(service!, "en", dict));
    expect(booking?.sale).toMatchObject({ slug: "match-making", priceInr: service!.priceInr, service: service!.name, locale: "en" });
  });

  it("is null when the link names no consultation, or one that doesn't exist", () => {
    expect(toolBooking("/services/", "en", dict)).toBeNull();
    expect(toolBooking("/contact/", "en", dict)).toBeNull();
    expect(toolBooking("/services/no-such-reading/", "en", dict)).toBeNull();
  });
});
