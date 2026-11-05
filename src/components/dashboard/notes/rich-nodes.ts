import { mergeAttributes, Node } from "@tiptap/core";

/**
 * The campaign editor's own blocks (`NoteEditor` with `rich`): a picture and
 * a button, each a whole line that's moved or deleted as one. They become
 * `![alt](src)` and `[Label](href){button}` in the campaign's text
 * (`src/lib/notes/editor-doc.ts`, `markdown.ts`).
 */

/** A picture between paragraphs. */
export const EmailImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: "" }, alt: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "img[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes, { class: "my-3 block h-auto w-full max-w-md rounded-2xl border border-border" })];
  },
});

/** A button with its words and where it goes. */
export const EmailButton = Node.create({
  name: "emailButton",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      label: { default: "", parseHTML: (element) => element.getAttribute("data-label") ?? "", renderHTML: (attributes) => ({ "data-label": attributes.label }) },
      href: { default: "", parseHTML: (element) => element.getAttribute("data-href") ?? "", renderHTML: (attributes) => ({ "data-href": attributes.href }) },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-email-button]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-email-button": "", class: "my-3" }),
      ["span", { class: "inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary" }, `${String(node.attrs.label)} →`],
      ["span", { class: "ml-2 align-middle text-xs text-muted" }, String(node.attrs.href)],
    ];
  },
});
