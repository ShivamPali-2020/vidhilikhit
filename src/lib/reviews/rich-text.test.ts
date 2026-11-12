import { describe, expect, it } from "vitest";
import { markSegments, parseInline, parseReviewBlocks } from "./rich-text";

describe("parseInline", () => {
  it("keeps plain text as one run", () => {
    expect(parseInline("just words")).toEqual([{ t: "text", s: "just words" }]);
  });

  it("reads bold, italic (* or _) runs around plain text", () => {
    expect(parseInline("a **big** change")).toEqual([
      { t: "text", s: "a " },
      { t: "strong", s: "big" },
      { t: "text", s: " change" },
    ]);
    expect(parseInline("truly *life-changing*")).toEqual([
      { t: "text", s: "truly " },
      { t: "em", s: "life-changing" },
    ]);
    expect(parseInline("_calm_ and clear")).toEqual([
      { t: "em", s: "calm" },
      { t: "text", s: " and clear" },
    ]);
  });

  it("never returns an empty list", () => {
    expect(parseInline("")).toEqual([{ t: "text", s: "" }]);
  });
});

describe("parseReviewBlocks", () => {
  it("splits paragraphs on blank lines and keeps single breaks as lines", () => {
    const blocks = parseReviewBlocks("First line\nsecond line\n\nNew para");
    expect(blocks).toEqual([
      { t: "p", lines: [[{ t: "text", s: "First line" }], [{ t: "text", s: "second line" }]] },
      { t: "p", lines: [[{ t: "text", s: "New para" }]] },
    ]);
  });

  it("reads a run of bullet lines as a list, with inline emphasis", () => {
    const blocks = parseReviewBlocks("- clarity\n- **honest** advice");
    expect(blocks).toEqual([
      {
        t: "ul",
        items: [[{ t: "text", s: "clarity" }], [{ t: "strong", s: "honest" }, { t: "text", s: " advice" }]],
      },
    ]);
  });

  it("drops blank blocks and normalises CRLF", () => {
    expect(parseReviewBlocks("\r\n\r\nhi\r\n\r\n")).toEqual([{ t: "p", lines: [[{ t: "text", s: "hi" }]] }]);
  });
});

describe("markSegments", () => {
  it("returns the whole text when there are no highlights", () => {
    expect(markSegments("a calm, clear reading", [])).toEqual([{ s: "a calm, clear reading", mark: false }]);
  });

  it("marks several phrases left to right", () => {
    expect(markSegments("truly calm and clearly honest", ["calm", "honest"])).toEqual([
      { s: "truly ", mark: false },
      { s: "calm", mark: true },
      { s: " and clearly ", mark: false },
      { s: "honest", mark: true },
    ]);
  });

  it("ignores phrases that aren't in the text and never overlaps", () => {
    expect(markSegments("calm reading", ["calm", "missing"])).toEqual([
      { s: "calm", mark: true },
      { s: " reading", mark: false },
    ]);
  });
});
