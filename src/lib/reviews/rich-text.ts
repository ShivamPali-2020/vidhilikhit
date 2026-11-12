/**
 * A tiny, safe formatting subset for client reviews - the only rich text the
 * site renders. Reviews are authored as plain words; the team may add light
 * emphasis in the dashboard. We parse a small Markdown subset into a simple
 * tree that React renders as real elements (never `dangerouslySetInnerHTML`),
 * so there is no way for review text to inject markup.
 *
 * Supported: blank-line paragraphs, single line breaks, `- ` / `• ` bullet
 * lists, `**bold**`, `*italic*` and `_italic_`. Everything else stays literal.
 * Pure and self-contained so the website and the dashboard format alike.
 */

/** A run of inline text, optionally emphasised. */
export type Span = { t: "text" | "strong" | "em"; s: string };

/** A paragraph (its lines, each a run of spans) or a bullet list (its items). */
export type Block = { t: "p"; lines: Span[][] } | { t: "ul"; items: Span[][] };

const BULLET = /^\s*[-•]\s+/;
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_/g;

/** A piece of text, flagged if it is one of the highlighted phrases. */
export type Segment = { s: string; mark: boolean };

/**
 * Splits text into highlighted / plain segments for the gold marker. Several
 * phrases may be highlighted; matches are found left to right and never
 * overlap (the earliest, at each point, wins). Phrases not found are ignored.
 */
export function markSegments(text: string, highlights: readonly string[]): Segment[] {
  const phrases = highlights.filter((phrase) => phrase.length > 0);
  if (phrases.length === 0) return [{ s: text, mark: false }];
  const out: Segment[] = [];
  let i = 0;
  while (i < text.length) {
    let at = -1;
    let len = 0;
    for (const phrase of phrases) {
      const found = text.indexOf(phrase, i);
      if (found >= 0 && (at === -1 || found < at)) {
        at = found;
        len = phrase.length;
      }
    }
    if (at === -1) {
      out.push({ s: text.slice(i), mark: false });
      break;
    }
    if (at > i) out.push({ s: text.slice(i, at), mark: false });
    out.push({ s: text.slice(at, at + len), mark: true });
    i = at + len;
  }
  return out.filter((segment) => segment.s.length > 0);
}

/** One line of text split into plain / bold / italic runs (emphasis is not nested). */
export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  INLINE.lastIndex = 0;
  while ((match = INLINE.exec(text)) !== null) {
    // An empty match can't happen (each branch needs ≥1 char), but guard anyway.
    if (match.index > last) spans.push({ t: "text", s: text.slice(last, match.index) });
    if (match[1] !== undefined) spans.push({ t: "strong", s: match[1] });
    else spans.push({ t: "em", s: (match[2] ?? match[3]) as string });
    last = INLINE.lastIndex;
  }
  if (last < text.length) spans.push({ t: "text", s: text.slice(last) });
  return spans.length > 0 ? spans : [{ t: "text", s: "" }];
}

/**
 * The review text as blocks: blank lines separate paragraphs; a run of lines
 * that all start with a bullet becomes a list; other newlines are soft breaks
 * inside a paragraph. Empty blocks are dropped.
 */
export function parseReviewBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((line) => line.replace(/\s+$/, "")).filter((line) => line.trim().length > 0);
    if (lines.length === 0) continue;
    if (lines.every((line) => BULLET.test(line))) {
      blocks.push({ t: "ul", items: lines.map((line) => parseInline(line.replace(BULLET, ""))) });
    } else {
      blocks.push({ t: "p", lines: lines.map((line) => parseInline(line)) });
    }
  }
  return blocks;
}
