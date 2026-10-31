"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { m } from "motion/react";
import { useState } from "react";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";

type ListEditorProps = {
  /** The list's heading (also each item's spoken name). */
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  /** "Paragraph {count}" / "Point {count}". */
  itemLabel: string;
  addLabel: string;
  labels: { remove: string; moveUp: string; moveDown: string };
  /** Paragraphs get a few lines each; points one. */
  multiline?: boolean;
  invalid?: boolean;
  max?: number;
};

const fieldClass =
  "w-full min-w-0 rounded-xl border border-border bg-bg px-3 py-2.5 text-base text-fg placeholder:text-muted/70 transition-colors sm:text-sm " +
  "focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-rose-500";

/**
 * A list of short texts (paragraphs, or points like "What you get"): each can
 * be edited, moved up or down, or removed, and more added. Items glide into
 * their new place when moved.
 */
export function ListEditor({ label, items, onChange, itemLabel, addLabel, labels, multiline, invalid, max = 12 }: ListEditorProps) {
  // Stable keys, so an item keeps its field (and glides) when it moves; renewed if the list is replaced from outside.
  const [keys, setKeys] = useState(() => items.map((_, index) => index + 1));
  const [last, setLast] = useState(items.length);
  if (keys.length !== items.length) {
    setKeys(items.map((_, index) => last + index + 1));
    setLast(last + items.length);
  }

  const set = (index: number, value: string) => onChange(items.map((item, i) => (i === index ? value : item)));
  const move = (index: number, by: -1 | 1) => {
    const swap = <T,>(list: T[]) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      if (item !== undefined) next.splice(index + by, 0, item);
      return next;
    };
    setKeys(swap(keys));
    onChange(swap(items));
  };
  const remove = (index: number) => {
    setKeys(keys.filter((_, i) => i !== index));
    onChange(items.filter((_, i) => i !== index));
  };
  const add = () => {
    setKeys([...keys, last + 1]);
    setLast(last + 1);
    onChange([...items, ""]);
  };
  return (
    <fieldset>
      <legend className="text-sm font-medium text-fg">{label}</legend>
      <ol className="mt-2 space-y-2">
        {items.map((item, index) => {
          const name = fillTemplate(itemLabel, { count: index + 1 });
          return (
            <m.li key={keys[index] ?? `extra-${index}`} layout="position" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="flex items-start gap-1.5">
              <span className="mt-2.5 w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-muted" aria-hidden>
                {index + 1}
              </span>
              {multiline ? (
                <textarea
                  value={item}
                  rows={3}
                  aria-label={`${label}: ${name}`}
                  aria-invalid={(invalid && !item.trim()) || undefined}
                  onChange={(event) => set(index, event.target.value)}
                  className={cn(fieldClass, "resize-y leading-relaxed")}
                />
              ) : (
                <input
                  value={item}
                  aria-label={`${label}: ${name}`}
                  aria-invalid={(invalid && !item.trim()) || undefined}
                  onChange={(event) => set(index, event.target.value)}
                  className={fieldClass}
                />
              )}
              <span className="flex shrink-0 flex-col sm:flex-row">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`${labels.moveUp}: ${name}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25"
                >
                  <ArrowUp className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`${labels.moveDown}: ${name}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25"
                >
                  <ArrowDown className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => remove(index)}
                  aria-label={`${labels.remove}: ${name}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25 dark:hover:text-rose-300"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </span>
            </m.li>
          );
        })}
      </ol>
      {items.length < max ? (
        <button
          type="button"
          onClick={add}
          className="ml-6 mt-2 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="size-4" aria-hidden />
          {addLabel}
        </button>
      ) : null}
    </fieldset>
  );
}
