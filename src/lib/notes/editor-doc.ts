import type { JSONContent } from "@tiptap/core";
import type { NoteBlock, NoteLine } from "@/types";

/**
 * Notes between their text (`markdown.ts`) and the editor's document
 * (Tiptap's JSON). Nested lists and anything the notes can't keep flatten
 * into what they can: headings, paragraphs with line breaks, bullet and
 * numbered lists, bold and italic.
 */

const runsToContent = (line: NoteLine): JSONContent[] =>
  line
    .filter((run) => run.text)
    .map((run) => {
      const marks = [...(run.bold ? [{ type: "bold" }] : []), ...(run.italic ? [{ type: "italic" }] : [])];
      return { type: "text", text: run.text, ...(marks.length ? { marks } : {}) };
    });

const linesToContent = (lines: NoteLine[]): JSONContent[] =>
  lines.flatMap((line, index) => [...(index > 0 ? [{ type: "hardBreak" }] : []), ...runsToContent(line)]);

const item = (line: NoteLine): JSONContent => ({ type: "listItem", content: [{ type: "paragraph", content: runsToContent(line) }] });

/** A note's blocks as the editor's document. */
export const toDoc = (blocks: NoteBlock[]): JSONContent => ({
  type: "doc",
  content:
    blocks.length === 0
      ? [{ type: "paragraph" }]
      : blocks.map((block) => {
          if (block.type === "heading") return { type: "heading", attrs: { level: 3 }, content: runsToContent(block.text) };
          if (block.type === "bullets") return { type: "bulletList", content: block.items.map(item) };
          if (block.type === "numbers") return { type: "orderedList", attrs: { start: block.start }, content: block.items.map(item) };
          return { type: "paragraph", content: linesToContent(block.lines) };
        }),
});

/** The lines of a run of inline content (hard breaks split them). */
const linesOf = (content: JSONContent[] = []): NoteLine[] => {
  const lines: NoteLine[] = [[]];
  for (const node of content) {
    if (node.type === "hardBreak") lines.push([]);
    else if (node.type === "text" && node.text) {
      const marks = new Set((node.marks ?? []).map((mark) => mark.type));
      lines.at(-1)?.push({ text: node.text, ...(marks.has("bold") ? { bold: true } : {}), ...(marks.has("italic") ? { italic: true } : {}) });
    }
  }
  return lines;
};

/** Every list item's text, nested lists flattened in order. */
const itemsOf = (list: JSONContent): NoteLine[] =>
  (list.content ?? []).flatMap((listItem) =>
    (listItem.content ?? []).flatMap((child) =>
      child.type === "bulletList" || child.type === "orderedList" ? itemsOf(child) : linesOf(child.content).map((line) => line),
    ),
  );

const hasText = (line: NoteLine) => line.some((run) => run.text.trim());

/** The editor's document as a note's blocks. */
export const fromDoc = (doc: JSONContent): NoteBlock[] =>
  (doc.content ?? []).flatMap((node): NoteBlock[] => {
    if (node.type === "heading") {
      const text = linesOf(node.content).flat();
      return hasText(text) ? [{ type: "heading", text }] : [];
    }
    if (node.type === "bulletList" || node.type === "orderedList") {
      const items = itemsOf(node).filter(hasText);
      if (items.length === 0) return [];
      return node.type === "bulletList" ? [{ type: "bullets", items }] : [{ type: "numbers", items, start: Number(node.attrs?.start ?? 1) || 1 }];
    }
    const lines = linesOf(node.content);
    return lines.some(hasText) ? [{ type: "paragraph", lines }] : [];
  });
