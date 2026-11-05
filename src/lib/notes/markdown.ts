import type { NoteBlock, NoteInline, NoteLine } from "../../types/notes.ts";

/**
 * Notes as text with a few Markdown marks (`src/types/notes.ts`). Reading is
 * forgiving, so text pasted from WhatsApp (`*bold*`, `_italic_`, "• " lists)
 * or ChatGPT (`**bold**`, `# headings`, "1. " lists) comes in formatted;
 * writing always uses one form: `### `, `- `, `1. `, `**bold**`, `_italic_`.
 *
 * Campaign emails (`{ rich: true }`) also have pictures (`![alt](https://…)`),
 * buttons (`[Label](https://…){button}`), a divider (`---`) and highlighted
 * cards (lines starting `> `), each on its own line. Only https links (and
 * mailto:, tel: for buttons) count; anything else stays text.
 */

const HEADING = /^#{1,6}\s+(.*)$/;
const BULLET = /^\s*[-*•–]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const IMAGE = /^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)$/;
const BUTTON = /^\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:)[^\s)]+)\)\{button\}$/;
const DIVIDER = /^(?:-{3,}|\*{3,}|_{3,})$/;
const CALLOUT = /^>\s?(.*)$/;

export type ParseOptions = {
  /** Pictures, buttons, the divider and highlighted cards (campaign emails). */
  rich?: boolean;
};

/** Characters a `\` before them keeps as they are (marks, and what starts a heading or list item). */
const ESCAPABLE = new Set(["\\", "*", "_", "#", "-", "•", "–", ".", ")", ">", "!", "["]);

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

/** A note's text as blocks: headings, paragraphs (keeping line breaks) and lists (and, `rich`, pictures, buttons, dividers and cards). */
export const parseNote = (source: string, { rich = false }: ParseOptions = {}): NoteBlock[] => {
  const blocks: NoteBlock[] = [];
  const last = () => blocks.at(-1);
  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      blocks.push({ type: "paragraph", lines: [] });
      continue;
    }
    if (rich) {
      const trimmed = line.trim();
      const image = IMAGE.exec(trimmed);
      const button = BUTTON.exec(trimmed);
      const callout = CALLOUT.exec(trimmed);
      if (image) {
        blocks.push({ type: "image", alt: (image[1] ?? "").trim(), src: image[2] ?? "" });
        continue;
      }
      if (button) {
        blocks.push({ type: "button", label: (button[1] ?? "").trim(), href: button[2] ?? "" });
        continue;
      }
      if (DIVIDER.test(trimmed)) {
        blocks.push({ type: "divider" });
        continue;
      }
      if (callout) {
        const previous = last();
        if (previous?.type === "callout") previous.lines.push(parseInline(callout[1] ?? ""));
        else blocks.push({ type: "callout", lines: [parseInline(callout[1] ?? "")] });
        continue;
      }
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
  // Blank lines only separate blocks; a card's empty lines at its ends go.
  return blocks.filter((block) => block.type !== "paragraph" || block.lines.length > 0).map((block) =>
    block.type === "callout" ? { ...block, lines: trimLines(block.lines) } : block,
  );
};

/** Lines without empty ones at either end. */
const trimLines = (lines: NoteLine[]): NoteLine[] => {
  const filled = (line: NoteLine) => line.some((run) => run.text.trim());
  const first = lines.findIndex(filled);
  if (first < 0) return [];
  const lastFilled = lines.length - 1 - [...lines].reverse().findIndex(filled);
  return lines.slice(first, lastFilled + 1);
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

/** A line that would read as a heading, list item, card, picture, button or divider unless escaped. */
const guardStart = (text: string) =>
  text
    .replace(/^(#{1,6}\s)/, "\\$1")
    .replace(/^([-•–]\s)/, "\\$1")
    .replace(/^(\d{1,3})([.)]\s)/, "$1\\$2")
    .replace(/^([>[])/, "\\$1")
    .replace(/^(!\[)/, "\\$1")
    .replace(/^(-{3,})$/, "\\$1");

/** Text inside `[…]` (a picture's description, a button's words): no brackets or line breaks. */
const bracketed = (text: string) => text.replace(/[[\]\n]/g, " ").replace(/\s+/g, " ").trim();

/** Blocks back to a note's text (the one written form). */
export const writeNote = (blocks: NoteBlock[]): string =>
  blocks
    .map((block) => {
      if (block.type === "heading") return `### ${writeInline(block.text)}`;
      if (block.type === "bullets") return block.items.map((item) => `- ${writeInline(item)}`).join("\n");
      if (block.type === "numbers") return block.items.map((item, index) => `${block.start + index}. ${writeInline(item)}`).join("\n");
      if (block.type === "image") return `![${bracketed(block.alt)}](${block.src})`;
      if (block.type === "button") return `[${bracketed(block.label)}](${block.href}){button}`;
      if (block.type === "divider") return "---";
      if (block.type === "callout") return block.lines.map((line) => `> ${writeInline(line)}`.trimEnd()).join("\n");
      return block.lines.map((line) => guardStart(writeInline(line))).join("\n");
    })
    .filter(Boolean)
    .join("\n\n")
    .trim();

/** A note's words without marks (for search, previews and counting). */
export const plainNote = (source: string, options: ParseOptions = {}): string =>
  parseNote(source, options)
    .map((block) => {
      if (block.type === "image") return block.alt;
      if (block.type === "button") return block.label;
      if (block.type === "divider") return "";
      const lines = block.type === "heading" ? [block.text] : block.type === "paragraph" || block.type === "callout" ? block.lines : block.items;
      return lines.map((line) => line.map((run) => run.text).join("")).join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
