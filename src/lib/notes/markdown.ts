import type { NoteBlock, NoteInline, NoteLine } from "../../types/notes.ts";

/**
 * Notes as text with a few Markdown marks (`src/types/notes.ts`). Reading is
 * forgiving, so text pasted from WhatsApp (`*bold*`, `_italic_`, "• " lists)
 * or ChatGPT (`**bold**`, `# headings`, "1. " lists) comes in formatted;
 * writing always uses one form: `### `, `- `, `1. `, `**bold**`, `_italic_`.
 */

const HEADING = /^#{1,6}\s+(.*)$/;
const BULLET = /^\s*[-*•–]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;

/** Characters a `\` before them keeps as they are (marks, and what starts a heading or list item). */
const ESCAPABLE = new Set(["\\", "*", "_", "#", "-", "•", "–", ".", ")"]);

/** `**bold**` or `*bold*` (WhatsApp), `_italic_`; `\` escapes a mark. */
export const parseInline = (source: string): NoteLine => {
  const runs: NoteInline[] = [];
  let text = "";
  let bold = false;
  let italic = false;
  const push = () => {
    if (!text) return;
    runs.push({ text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
    text = "";
  };
  // A mark opens only before a non-space and closes only after one, and only when it's closed later on the line.
  const closes = (from: number, mark: string) => {
    const at = source.indexOf(mark, from);
    return at >= from && source[at - 1] !== " " && source[at - 1] !== "\\";
  };
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? "";
    const next = source[index + 1] ?? "";
    if (char === "\\" && ESCAPABLE.has(next)) {
      text += next;
      index += 1;
      continue;
    }
    if (char === "*") {
      const double = next === "*";
      const mark = double ? "**" : "*";
      const after = source[index + mark.length] ?? "";
      if (bold ? source[index - 1] !== " " : after && after !== " " && closes(index + mark.length + 1, mark)) {
        push();
        bold = !bold;
        index += mark.length - 1;
        continue;
      }
    }
    if (char === "_") {
      const before = source[index - 1] ?? " ";
      const wordInside = /[\p{L}\p{N}]/u.test(before) && /[\p{L}\p{N}]/u.test(next);
      if (!wordInside && (italic ? before !== " " : next && next !== " " && closes(index + 2, "_"))) {
        push();
        italic = !italic;
        continue;
      }
    }
    text += char;
  }
  push();
  return runs;
};

/** A note's text as blocks: headings, paragraphs (keeping line breaks) and lists. */
export const parseNote = (source: string): NoteBlock[] => {
  const blocks: NoteBlock[] = [];
  const last = () => blocks.at(-1);
  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      blocks.push({ type: "paragraph", lines: [] });
      continue;
    }
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    const previous = last();
    if (heading) blocks.push({ type: "heading", text: parseInline(heading[1] ?? "") });
    else if (bullet) {
      if (previous?.type === "bullets") previous.items.push(parseInline(bullet[1] ?? ""));
      else blocks.push({ type: "bullets", items: [parseInline(bullet[1] ?? "")] });
    } else if (number) {
      if (previous?.type === "numbers") previous.items.push(parseInline(number[2] ?? ""));
      else blocks.push({ type: "numbers", start: Number(number[1]), items: [parseInline(number[2] ?? "")] });
    } else if (previous?.type === "paragraph" && previous.lines.length > 0) previous.lines.push(parseInline(line.trim()));
    else blocks.push({ type: "paragraph", lines: [parseInline(line.trim())] });
  }
  // Blank lines only separate blocks.
  return blocks.filter((block) => block.type !== "paragraph" || block.lines.length > 0);
};

/** Escapes what would read as a mark. */
const escape = (text: string) => text.replace(/([\\*_])/g, "\\$1");

/** Runs back to text: `**bold**`, `_italic_` (marks hug the words; spaces stay outside). */
export const writeInline = (line: NoteLine): string =>
  line
    .map(({ text, bold, italic }) => {
      const [, lead = "", core = "", trail = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
      if (!core) return text;
      let out = escape(core);
      if (italic) out = `_${out}_`;
      if (bold) out = `**${out}**`;
      return `${lead}${out}${trail}`;
    })
    .join("");

/** A line that would read as a heading or list item unless escaped. */
const guardStart = (text: string) => text.replace(/^(#{1,6}\s)/, "\\$1").replace(/^([-•–]\s)/, "\\$1").replace(/^(\d{1,3})([.)]\s)/, "$1\\$2");

/** Blocks back to a note's text (the one written form). */
export const writeNote = (blocks: NoteBlock[]): string =>
  blocks
    .map((block) => {
      if (block.type === "heading") return `### ${writeInline(block.text)}`;
      if (block.type === "bullets") return block.items.map((item) => `- ${writeInline(item)}`).join("\n");
      if (block.type === "numbers") return block.items.map((item, index) => `${block.start + index}. ${writeInline(item)}`).join("\n");
      return block.lines.map((line) => guardStart(writeInline(line))).join("\n");
    })
    .filter(Boolean)
    .join("\n\n")
    .trim();

/** A note's words without marks (for search, previews and counting). */
export const plainNote = (source: string): string =>
  parseNote(source)
    .map((block) => {
      const lines = block.type === "heading" ? [block.text] : block.type === "paragraph" ? block.lines : block.items;
      return lines.map((line) => line.map((run) => run.text).join("")).join("\n");
    })
    .join("\n\n");
