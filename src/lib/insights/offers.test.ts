import { describe, expect, it } from "vitest";
import type { OfferResult } from "@/types";
import { offerRows, offersTakeaway, renewalRate } from "./offers";

const offer = (over: Partial<OfferResult>): OfferResult => ({ id: "o", name: "Offer", code: null, uses: 0, free: 0, newClients: 0, discount: 0, paise: 0, ...over });
const money = (paise: number) => `₹${paise / 100}`;

describe("offer rows", () => {
  it("works out each offer's cost per new client and its bar against the biggest", () => {
    const rows = offerRows([
      offer({ id: "a", uses: 4, newClients: 3, discount: 60000, paise: 540000 }),
      offer({ id: "b", uses: 2, newClients: 0, discount: 30000, paise: 270000 }),
    ]);
    expect(rows.map((row) => [row.id, row.costPerNew, row.share])).toEqual([
      ["a", 20000, 1],
      ["b", null, 0.5],
    ]);
  });

  it("bars the team's offers by uses, with no cost", () => {
    const rows = offerRows([offer({ id: "a", uses: 4, newClients: 2, discount: null, paise: null }), offer({ id: "b", uses: 1, discount: null, paise: null })]);
    expect(rows.map((row) => [row.costPerNew, row.share])).toEqual([
      [null, 1],
      [null, 0.25],
    ]);
  });
});

describe("the takeaway", () => {
  it("names the offer that won the most new clients, with what each cost owners", () => {
    const offers = [offer({ name: "Diwali", newClients: 3, discount: 45000 }), offer({ name: "Holi", newClients: 5, discount: 100000 }), offer({ name: "One", newClients: 1 })];
    expect(offersTakeaway(offers, money)).toEqual({ key: "owner", values: { name: "Holi", count: 5, cost: "₹200" } });
    expect(offersTakeaway([offer({ name: "Holi", newClients: 2, discount: null, paise: null })], money)).toEqual({ key: "team", values: { name: "Holi", count: 2 } });
  });

  it("says nothing until an offer has won two new clients", () => {
    expect(offersTakeaway([offer({ newClients: 1 })], money)).toBeNull();
    expect(offersTakeaway([], money)).toBeNull();
  });
});

describe("renewals", () => {
  it("is the share renewed of those that ended, or nothing when none ended", () => {
    expect(renewalRate({ ended: 3, renewed: 2 })).toBe(67);
    expect(renewalRate({ ended: 0, renewed: 0 })).toBeNull();
  });
});
