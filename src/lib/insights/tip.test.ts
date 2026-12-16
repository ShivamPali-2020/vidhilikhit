import { describe, expect, it } from "vitest";
import { TIP_WIDTH, tipSpot } from "./tip";

const view = { width: 1200, height: 800 };

describe("an info tip's bubble", () => {
  it("sits centred under its button", () => {
    expect(tipSpot({ left: 500, top: 100, bottom: 120, width: 20 }, view)).toEqual({ left: 510 - TIP_WIDTH / 2, top: 128, width: TIP_WIDTH, above: false });
  });

  it("stays inside the window at either edge", () => {
    expect(tipSpot({ left: 2, top: 100, bottom: 120, width: 20 }, view).left).toBe(8);
    expect(tipSpot({ left: 1190, top: 100, bottom: 120, width: 20 }, view).left).toBe(1200 - TIP_WIDTH - 8);
  });

  it("goes above when there's no room below, and narrows on a small phone", () => {
    expect(tipSpot({ left: 500, top: 700, bottom: 720, width: 20 }, view)).toMatchObject({ top: 692, above: true });
    expect(tipSpot({ left: 100, top: 100, bottom: 120, width: 20 }, { width: 280, height: 600 })).toEqual({ left: 8, top: 128, width: 264, above: false });
  });
});
