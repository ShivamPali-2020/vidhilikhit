import { describe, expect, it } from "vitest";
import { joinDictated, spokenText } from "./dictation";
import { fromDoc, toDoc } from "./editor-doc";
import { parseInline, parseNote, plainNote, writeNote } from "./markdown";
import { findNear, latinWordBefore } from "./transliterate";

describe("note text", () => {
  it("reads plain text as it always was (old notes keep their line breaks)", () => {
    expect(parseNote("Wear a pearl on Monday.\nChant daily.\n\nSee you in March.")).toEqual([
      { type: "paragraph", lines: [[{ text: "Wear a pearl on Monday." }], [{ text: "Chant daily." }]] },
      { type: "paragraph", lines: [[{ text: "See you in March." }]] },
    ]);
  });

  it("reads WhatsApp and ChatGPT formatting", () => {
    expect(parseNote("*Remedies*\n• Chant _daily_\n• Donate on Saturday\n## Next steps\n1. Rest\n2. Call me")).toEqual([
      { type: "paragraph", lines: [[{ text: "Remedies", bold: true }]] },
      { type: "bullets", items: [[{ text: "Chant " }, { text: "daily", italic: true }], [{ text: "Donate on Saturday" }]] },
      { type: "heading", text: [{ text: "Next steps" }] },
      { type: "numbers", start: 1, items: [[{ text: "Rest" }], [{ text: "Call me" }]] },
    ]);
    expect(parseInline("A **very** good *day*")).toEqual([{ text: "A " }, { text: "very", bold: true }, { text: " good " }, { text: "day", bold: true }]);
  });

  it("leaves stars and underscores that aren't marks alone", () => {
    expect(parseInline("5 * 3 = 15")).toEqual([{ text: "5 * 3 = 15" }]);
    expect(parseInline("file_name_here and *open")).toEqual([{ text: "file_name_here and *open" }]);
  });

  it("writes one form and reads it back unchanged, marks in the words escaped", () => {
    const blocks = parseNote("### Remedies\n- Wear **ruby**\n- Fast on _Tuesday_\n\n3. Third\n4. Fourth\n\nUse 2*3 and a_b.\n# not a heading\n- not a list");
    const text = writeNote(blocks);
    expect(text).toBe("### Remedies\n\n- Wear **ruby**\n- Fast on _Tuesday_\n\n3. Third\n4. Fourth\n\nUse 2\\*3 and a\\_b.\n\n### not a heading\n\n- not a list");
    expect(parseNote(text)).toEqual(blocks);
    const escaped = writeNote([{ type: "paragraph", lines: [[{ text: "# hash" }], [{ text: "- dash" }], [{ text: "1. one" }]] }]);
    expect(escaped).toBe("\\# hash\n\\- dash\n1\\. one");
    expect(parseNote(escaped)).toEqual([{ type: "paragraph", lines: [[{ text: "# hash" }], [{ text: "- dash" }], [{ text: "1. one" }]] }]);
  });

  it("keeps spaces outside the marks", () => {
    expect(writeNote([{ type: "paragraph", lines: [[{ text: "Wear " }, { text: "ruby ", bold: true }, { text: "daily" }]] }])).toBe("Wear **ruby** daily");
  });

  it("gives the words without marks", () => {
    expect(plainNote("### Remedies\n- Wear **ruby**")).toBe("Remedies\n\nWear ruby");
  });
});

describe("the editor's document", () => {
  it("round-trips a note", () => {
    const blocks = parseNote("### Remedies\n\n- Wear **ruby**\n- Fast on _Tuesday_\n\n2. Rest\n\nLine one\nLine two");
    expect(fromDoc(toDoc(blocks))).toEqual(blocks);
  });

  it("flattens nested lists and drops empty blocks", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph" },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "One" }] },
                { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One a" }] }] }] },
              ],
            },
          ],
        },
        { type: "heading", attrs: { level: 1 }, content: [] },
      ],
    };
    expect(fromDoc(doc)).toEqual([{ type: "bullets", items: [[{ text: "One" }], [{ text: "One a" }]] }]);
  });
});

describe("voice typing", () => {
  it("applies punctuation said aloud, in each language", () => {
    expect(spokenText("wear a ruby comma chant daily full stop new line see you soon question mark", "en")).toBe("Wear a ruby, chant daily.\nSee you soon?");
    expect(spokenText("रोज़ जाप करें पूर्ण विराम नई लाइन सोमवार को व्रत रखें", "hi")).toBe("रोज़ जाप करें।\nसोमवार को व्रत रखें");
    expect(spokenText("रोज जप करा पूर्णविराम नवीन ओळ सोमवारी उपवास करा", "mr")).toBe("रोज जप करा.\nसोमवारी उपवास करा");
  });

  it("joins what was said to what's already written", () => {
    expect(joinDictated("chant daily", "", "en")).toBe("Chant daily");
    expect(joinDictated("chant daily", "Wear a ruby.", "en")).toBe(" Chant daily");
    expect(joinDictated("and fast", "Wear a ruby", "en")).toBe(" and fast");
    expect(joinDictated("Siddhesh said so", "As", "en")).toBe(" Siddhesh said so");
    expect(joinDictated(", then rest", "Chant", "en")).toBe(", then rest");
    expect(joinDictated("व्रत रखें", "जाप करें। ", "hi")).toBe("व्रत रखें");
  });
});

describe("English letters to Hindi and Marathi", () => {
  it("finds the English word before the cursor, but not in links, emails, codes or placeholders", () => {
    expect(latinWordBefore("आज namaste", 10)).toEqual({ start: 3, word: "namaste" });
    expect(latinWordBefore("aaj ka", 6)).toEqual({ start: 4, word: "ka" });
    for (const text of ["meet.google", "siddhesh@gmail", "VL-ABC", "{note", "2nd", "आज "]) expect(latinWordBefore(text, text.length)).toBeNull();
  });

  it("finds a word again after an earlier one changed length", () => {
    // "aaj" became "आज" (one character shorter) while "ka" waited for its spelling.
    expect(findNear("आज ka दिन", "ka", 4)).toBe(3);
    expect(findNear("kaka ka", "ka", 5)).toBe(5);
    expect(findNear("आज दिन", "ka", 3)).toBeNull();
  });
});
