import { describe, expect, it } from "vitest";
import { priceLadder } from "./ladder";

const rupees = (value: number) => value * 100;

describe("the price ladder", () => {
  it("a combo with an offer on top: Worth → combo price → offer → you pay", () => {
    const ladder = priceLadder({ pricePaise: rupees(17_000), worthPaise: rupees(20_000), offer: { label: "Diwali offer", offPaise: rupees(2_000) } });
    expect(ladder).toEqual({
      topPaise: rupees(20_000),
      worthPaise: rupees(20_000),
      pricePaise: rupees(17_000),
      payPaise: rupees(15_000),
      steps: [
        { kind: "bundle", label: null, offPaise: rupees(3_000) },
        { kind: "offer", label: "Diwali offer", offPaise: rupees(2_000) },
      ],
      savePaise: rupees(5_000),
      savePercent: 25,
    });
  });

  it("a combo alone saves its Worth", () => {
    const ladder = priceLadder({ pricePaise: rupees(17_000), worthPaise: rupees(20_000) });
    expect(ladder.topPaise).toBe(rupees(20_000));
    expect(ladder.payPaise).toBe(rupees(17_000));
    expect(ladder.steps).toEqual([{ kind: "bundle", label: null, offPaise: rupees(3_000) }]);
    expect(ladder.savePercent).toBe(15);
  });

  it("a single consultation with an offer crosses out its own price", () => {
    const ladder = priceLadder({ pricePaise: rupees(3_299), offer: { label: "DIWALI", offPaise: rupees(500) } });
    expect(ladder.topPaise).toBe(rupees(3_299));
    expect(ladder.worthPaise).toBeNull();
    expect(ladder.payPaise).toBe(rupees(2_799));
    // 15.16% is shown as 15%, never more than it saves.
    expect(ladder.savePercent).toBe(15);
  });

  it("nothing saved: no crossed-out price and no steps", () => {
    const ladder = priceLadder({ pricePaise: rupees(3_299), worthPaise: rupees(3_000), offer: { label: null, offPaise: 0 } });
    expect(ladder.topPaise).toBeNull();
    expect(ladder.steps).toEqual([]);
    expect(ladder.savePaise).toBe(0);
    expect(ladder.savePercent).toBe(0);
  });

  it("an offer never takes more than the price (free)", () => {
    const ladder = priceLadder({ pricePaise: rupees(17_000), worthPaise: rupees(20_000), offer: { label: "Family", offPaise: rupees(99_999) } });
    expect(ladder.payPaise).toBe(0);
    expect(ladder.steps[1]?.offPaise).toBe(rupees(17_000));
    expect(ladder.savePercent).toBe(100);
  });
});
