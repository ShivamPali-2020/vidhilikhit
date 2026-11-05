/**
 * Notes with light formatting (session notes for clients, the team's notes),
 * stored as text with a few Markdown marks: `### ` headings, `- ` and `1. `
 * lists, `**bold**` and `_italic_`. Plain text is a valid note, so notes
 * written before formatting read as they did. See `src/lib/notes/markdown.ts`.
 */

/** A run of text and how it's styled. */
export type NoteInline = { text: string; bold?: boolean; italic?: boolean };

/** One line of a note: its runs. */
export type NoteLine = NoteInline[];

/** A block of a note. Paragraph lines keep their line breaks. */
export type NoteBlock =
  | { type: "heading"; text: NoteLine }
  | { type: "paragraph"; lines: NoteLine[] }
  | { type: "bullets"; items: NoteLine[] }
  | { type: "numbers"; items: NoteLine[]; start: number }
  // Campaign emails only (`parseNote(text, { rich: true })`):
  /** A picture: `![alt](https://…)` on its own line. */
  | { type: "image"; src: string; alt: string }
  /** A button: `[Book now](https://…){button}` on its own line. */
  | { type: "button"; label: string; href: string }
  /** A line across: `---`. */
  | { type: "divider" }
  /** A highlighted card (an offer, a date to remember): lines starting `> `. */
  | { type: "callout"; lines: NoteLine[] };

/** Languages the dashboard can listen to (voice typing) and type in. */
export type WritingLanguage = "en" | "hi" | "mr";

/** One heard phrase: final once the recogniser is sure of it. */
export type SpeechResultLike = { readonly isFinal: boolean; readonly 0: { readonly transcript: string } };

/**
 * The browser's speech recogniser (`SpeechRecognition`, `webkitSpeechRecognition`
 * in Chrome, Edge and Safari; Firefox has none). Only what voice typing uses.
 */
export type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResultLike> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
