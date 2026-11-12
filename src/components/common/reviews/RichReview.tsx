import { Fragment, type ReactNode } from "react";
import { markSegments, parseReviewBlocks, type Span } from "@/lib/reviews/rich-text";
import { cn } from "@/lib/utils/cn";

/** Bottom-edge gold highlighter stroke under highlighted phrases (`bg-transparent` clears browser `<mark>` yellow). */
const MARK =
  "rounded-sm bg-transparent bg-[linear-gradient(transparent_58%,rgb(var(--c-accent)/0.38)_58%)] px-0.5 text-fg [box-decoration-break:clone]";

/** Plain text with any highlighted phrases under the gold marker. */
function withHighlights(text: string, highlights: readonly string[]): ReactNode {
  const segments = markSegments(text, highlights);
  if (segments.length === 1 && !segments[0]!.mark) return text;
  return segments.map((segment, index) =>
    segment.mark ? (
      <mark key={index} className={MARK}>
        {segment.s}
      </mark>
    ) : (
      <Fragment key={index}>{segment.s}</Fragment>
    ),
  );
}

function spans(runs: Span[], highlights: readonly string[]): ReactNode {
  return runs.map((run, index) => {
    const inner = withHighlights(run.s, highlights);
    if (run.t === "strong") return <strong key={index} className="font-semibold text-fg">{inner}</strong>;
    if (run.t === "em") return <em key={index}>{inner}</em>;
    return <Fragment key={index}>{inner}</Fragment>;
  });
}

/**
 * Renders a client review's words with the site's small formatting subset
 * (paragraphs, line breaks, bullets, bold, italic - see `rich-text.ts`) and
 * the optional gold highlight. Used on the website and in the dashboard so a
 * review reads the same in both. Safe: text becomes real elements, never HTML.
 */
export function RichReview({ text, highlights, className }: { text: string; highlights?: readonly string[] | null; className?: string }) {
  const blocks = parseReviewBlocks(text);
  const marks = highlights ?? [];
  return (
    <div className={cn("space-y-3 text-pretty leading-relaxed", className)}>
      {blocks.map((block, index) =>
        block.t === "ul" ? (
          <ul key={index} className="space-y-1.5">
            {block.items.map((item, item_index) => (
              <li key={item_index} className="flex gap-2.5">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-accent-ink/70" />
                <span className="min-w-0">{spans(item, marks)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={index}>
            {block.lines.map((line, line_index) => (
              <Fragment key={line_index}>
                {line_index > 0 ? <br /> : null}
                {spans(line, marks)}
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
