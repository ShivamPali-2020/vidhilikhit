"use client";

import type { Editor } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading3, Italic, List, ListOrdered, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { joinDictated } from "@/lib/notes/dictation";
import { fromDoc, toDoc } from "@/lib/notes/editor-doc";
import { parseNote, writeNote } from "@/lib/notes/markdown";
import { latinWordBefore } from "@/lib/notes/transliterate";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { WritingLanguage } from "@/types";
import { useDashboard } from "../DashboardShell";
import { useWriting, WORD_END } from "../writing/use-writing";
import { WritingBar } from "../writing/WritingBar";

export type NoteEditorProps = {
  /** The note's text (with its formatting marks). */
  value: string;
  onChange: (value: string) => void;
  /** The language to write in first (the client's, for their notes). */
  language: WritingLanguage;
  onLanguage: (language: WritingLanguage) => void;
  placeholder: string;
  label: string;
  /** Characters the note may have (formatting marks count). */
  max: number;
  /** Ctrl/⌘ + Enter. */
  onSubmit?: () => void;
  disabled?: boolean;
  /** Taller for notes to the client. */
  tall?: boolean;
};

/** Plain-text paste that carries formatting marks (WhatsApp, ChatGPT's copy button). */
const MARKED = /(^|\n)\s*([-*•–]\s|\d{1,3}[.)]\s|#{1,6}\s)|\*\*?[^*\s\n][^*\n]*\*|(^|\s)_[^_\s\n][^_\n]*_/;

/** The text before the cursor in its paragraph. */
const textBefore = (editor: Editor) => {
  const { $from } = editor.state.selection;
  return { text: $from.parent.textBetween(0, $from.parentOffset, undefined, "￼"), at: $from.pos };
};

/**
 * The notes editor: bold, italic, a heading and lists, with the writing help
 * under it (language, English letters to Hindi or Marathi, voice typing).
 * Pasting keeps formatting from other apps: Word, Google Docs and ChatGPT
 * (rich text), and WhatsApp's `*bold*` and `_italic_` (plain text). The note
 * is kept as text with a few marks (`src/lib/notes/markdown.ts`).
 */
export default function NoteEditor({ value, onChange, language, onLanguage, placeholder, label, max, onSubmit, disabled, tall }: NoteEditorProps) {
  const { content } = useDashboard();
  const w = content.writing;
  const emitted = useRef(value);
  const editorRef = useRef<Editor | null>(null);
  // Words waiting for their spelling, and the word last changed, follow later edits.
  const waiting = useRef(new Map<symbol, number>());
  const lastFrom = useRef<number | null>(null);

  const writing = useWriting(language, (spoken, heardIn) => {
    const editor = editorRef.current;
    if (!editor) return;
    const { from } = editor.state.selection;
    const before = editor.state.doc.textBetween(Math.max(0, from - 2), from, "\n", " ");
    const parts = joinDictated(spoken, before, heardIn).split(/\n+/);
    const chain = editor.chain().focus();
    parts.forEach((part, index) => {
      if (index > 0) chain.splitBlock();
      if (part) chain.insertContent({ type: "text", text: part });
    });
    chain.run();
  });

  /** A word ended at `from`: change it to its best spelling (if it's still there). */
  const convert = (from: number, word: string) => {
    const key = Symbol(word);
    waiting.current.set(key, from);
    void writing.spell(word).then((options) => {
      const at = waiting.current.get(key) ?? from;
      waiting.current.delete(key);
      const editor = editorRef.current;
      const best = options?.[0];
      if (!editor || !best || editor.state.doc.textBetween(at, at + word.length) !== word) return;
      editor.view.dispatch(editor.state.tr.insertText(best, at, at + word.length));
      lastFrom.current = at;
      writing.setChanged({ start: at, original: word, chosen: best, options: options ?? [] });
    });
  };

  // The editor is made once; its handlers read the latest of these.
  const latest = useRef({ writing, onChange, onSubmit, convert });
  useEffect(() => {
    latest.current = { writing, onChange, onSubmit, convert };
  });

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [3] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        link: false,
        strike: false,
        underline: false,
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: toDoc(parseNote(value)),
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        lang: language,
        class: cn(
          "w-full px-3.5 py-3 text-base leading-relaxed text-fg focus:outline-none sm:text-sm",
          tall ? "min-h-[9rem]" : "min-h-[5.5rem]",
          "[&_h3]:mb-1 [&_h3]:mt-3 [&_h3]:font-display [&_h3]:text-base [&_h3]:font-semibold first:[&_h3]:mt-0",
          "[&_p]:my-1.5 first:[&_p]:mt-0 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-0.5 [&_li_p]:my-0",
          "[&_strong]:font-semibold [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted/70 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
        ),
      },
      // Headings of any size come in as the notes' one heading.
      transformPastedHTML: (html) => html.replace(/<(\/?)h[1-6]\b/gi, "<$1h3"),
      handlePaste: (_view, event) => {
        const editor = editorRef.current;
        const data = event.clipboardData;
        if (!editor || !data) return false;
        const html = data.getData("text/html");
        const text = data.getData("text/plain");
        // Paragraphs or lists pasted into an empty list item go below the list, not inside it.
        const blocks = html ? /<(p|h[1-6]|ul|ol|div)\b/i.test(html) : text.includes("\n");
        const { $from, empty } = editor.state.selection;
        if (blocks && empty && $from.parent.content.size === 0 && editor.isActive("listItem")) editor.commands.liftListItem("listItem");
        if (html || !MARKED.test(text)) return false;
        editor.chain().focus().insertContent(toDoc(parseNote(text)).content ?? []).run();
        return true;
      },
      handleKeyDown: (_view, event) => {
        const editor = editorRef.current;
        if (!editor) return false;
        const { writing: help, onSubmit: submit, convert: change } = latest.current;
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && submit) {
          submit();
          return true;
        }
        if (event.key === "Escape" && help.typing) {
          help.keepEnglish();
          return true;
        }
        // Enter ends a word too (it starts a new paragraph, so no space is typed).
        if (event.key === "Enter" && help.letters && editor.state.selection.empty) {
          const { text, at } = textBefore(editor);
          const found = latinWordBefore(text, text.length);
          if (found) change(at - found.word.length, found.word);
        }
        return false;
      },
    },
    onUpdate: ({ editor: current, transaction }) => {
      const { writing: help, onChange: report, convert: change } = latest.current;
      const next = writeNote(fromDoc(current.getJSON()));
      emitted.current = next;
      report(next);
      if (!current.state.selection.empty) return;
      const { text, at } = textBefore(current);
      // One character typed that ends a word: change the word before it.
      if (help.letters && current.state.doc.content.size === transaction.before.content.size + 1 && WORD_END.test(text.at(-1) ?? "")) {
        const found = latinWordBefore(text, text.length - 1);
        if (found) change(at - 1 - found.word.length, found.word);
      }
      help.look(latinWordBefore(text, text.length)?.word ?? null);
    },
    onTransaction: ({ transaction }) => {
      if (!transaction.docChanged) return;
      for (const [key, at] of waiting.current) waiting.current.set(key, transaction.mapping.map(at));
      if (lastFrom.current !== null) lastFrom.current = transaction.mapping.map(lastFrom.current);
    },
    onBlur: () => latest.current.writing.setTyping(null),
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // A new value from outside (cleared after adding, loaded later): show it.
  useEffect(() => {
    if (!editor || value === emitted.current) return;
    emitted.current = value;
    editor.commands.setContent(toDoc(parseNote(value)), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (editor) editor.view.dom.setAttribute("lang", language);
  }, [editor, language]);

  const marks = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current?.isActive("bold") ?? false,
      italic: current?.isActive("italic") ?? false,
      heading: current?.isActive("heading") ?? false,
      bullets: current?.isActive("bulletList") ?? false,
      numbers: current?.isActive("orderedList") ?? false,
    }),
  });

  const tools: { key: keyof NonNullable<typeof marks>; icon: LucideIcon; label: string; run: () => void }[] = [
    { key: "bold", icon: Bold, label: w.bold, run: () => editor?.chain().focus().toggleBold().run() },
    { key: "italic", icon: Italic, label: w.italic, run: () => editor?.chain().focus().toggleItalic().run() },
    { key: "heading", icon: Heading3, label: w.heading, run: () => editor?.chain().focus().toggleHeading({ level: 3 }).run() },
    { key: "bullets", icon: List, label: w.bullets, run: () => editor?.chain().focus().toggleBulletList().run() },
    { key: "numbers", icon: ListOrdered, label: w.numbers, run: () => editor?.chain().focus().toggleOrderedList().run() },
  ];

  const pick = (option: string) => {
    if (!editor) return;
    const { text, at } = textBefore(editor);
    const found = latinWordBefore(text, text.length);
    if (!found) return;
    editor.chain().focus().insertContentAt({ from: at - found.word.length, to: at }, { type: "text", text: `${option} ` }).run();
    writing.setTyping(null);
  };

  const repick = (option: string) => {
    const last = writing.changed;
    const from = lastFrom.current;
    if (!editor || !last || from === null || editor.state.doc.textBetween(from, from + last.chosen.length) !== last.chosen) return writing.setChanged(null);
    editor.view.dispatch(editor.state.tr.insertText(option, from, from + last.chosen.length));
    writing.setChanged(option === last.original ? null : { ...last, chosen: option });
    editor.commands.focus();
  };

  const over = value.length - max;

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          "rounded-2xl border bg-bg transition-colors focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40",
          over > 0 ? "border-rose-600 dark:border-rose-400" : "border-border",
          disabled && "opacity-60",
        )}
      >
        <EditorContent editor={editor} />
      </div>
      <WritingBar
        writing={writing}
        onLanguage={onLanguage}
        onPick={pick}
        onRepick={repick}
        tools={
          <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-subtle p-0.5">
            {tools.map(({ key, icon: Icon, label: name, run }) => (
              <button
                key={key}
                type="button"
                aria-label={name}
                title={name}
                aria-pressed={marks?.[key] ?? false}
                disabled={!editor || disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={run}
                className={cn(
                  "grid size-7 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40",
                  marks?.[key] ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>
        }
      />
      {over > 0 ? (
        <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
          {fillTemplate(w.tooLong, { count: over })}
        </p>
      ) : null}
    </div>
  );
}
