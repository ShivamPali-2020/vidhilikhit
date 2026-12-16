import { describe, expect, it } from "vitest";
import { listFoot } from "./paging";

describe("the foot of a list that loads as it's scrolled", () => {
  it("loads more by itself while there's more and nothing went wrong", () => {
    expect(listFoot(50, 1240, "idle", 50)).toBe("auto");
    expect(listFoot(100, 1240, "busy", 50)).toBe("busy");
  });

  it("stops loading by itself after a failure, until Try again", () => {
    expect(listFoot(100, 1240, "failed", 50)).toBe("failed");
  });

  it("says that's all only when there was more than one page", () => {
    expect(listFoot(1240, 1240, "idle", 50)).toBe("end");
    expect(listFoot(12, 12, "idle", 50)).toBe("none");
    expect(listFoot(50, 50, "idle", 50)).toBe("none");
  });
});
