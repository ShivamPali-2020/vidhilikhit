import { Fragment } from "react";
import { parseNote } from "@/lib/notes/markdown";
import { cn } from "@/lib/utils/cn";
import type { NoteLine } from "@/types";

/** A line's runs: bold and italic as they were written. */
function Runs({ line }: { line: NoteLine }) {
  return (
    <>
      {line.map((run, index) => {
        let node = <>{run.text}</>;
        if (run.italic) node = <em>{node}</em>;
        if (run.bold) node = <strong className="font-semibold">{node}</strong>;
        return <Fragment key={index}>{node}</Fragment>;
      })}
    </>
  );
}

/**
 * A note as it was formatted (headings, lists, bold, italic, line breaks):
 * session notes on the client's account page, notes in the dashboard. Text
 * only, never HTML, so nothing in a note can run.
 */
export function NoteView({ text, lang, className }: { text: string; lang?: string; className?: string }) {
  return (
    <div lang={lang} className={cn("space-y-2 text-sm leading-relaxed text-fg [overflow-wrap:anywhere]", className)}>
      {parseNote(text).map((block, index) => {
        if (block.type === "heading") {
          return (
            <h4 key={index} className="pt-1 font-display text-base font-semibold text-fg first:pt-0">
              <Runs line={block.text} />
            </h4>
          );
        }
        if (block.type === "bullets" || block.type === "numbers") {
          const items = block.items.map((item, at) => (
            <li key={at} className="pl-0.5">
              <Runs line={item} />
            </li>
          ));
          return block.type === "bullets" ? (
            <ul key={index} className="list-disc space-y-1 pl-5 marker:text-accent-ink">
              {items}
            </ul>
          ) : (
            <ol key={index} start={block.start} className="list-decimal space-y-1 pl-5 marker:font-semibold marker:text-accent-ink">
              {items}
            </ol>
          );
        }
        // Pictures, buttons and cards are campaign emails' only (not parsed here).
        if (block.type !== "paragraph") return null;
        return (
          <p key={index}>
            {block.lines.map((line, at) => (
              <Fragment key={at}>
                {at > 0 ? <br /> : null}
                <Runs line={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
