"use client";

import { ArrowDown, ArrowUp, ChevronDown, Link2, Plus, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState } from "react";
import type { z } from "zod";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { blankLike, childSchema, humanize, kindOf, limitsOf, pathKey } from "@/lib/dashboard/page-form";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { ListEditor } from "../services/ListEditor";
import { Switch } from "../ui/controls";
import { SmartText } from "../writing/SmartText";

type Labels = DashboardContent["pages"];

/** What every field needs from the editor: words, the problems found, and the preview's "find this" hook. */
export type FormContext = {
  labels: Labels;
  problems: Map<string, z.core.$ZodIssue>;
  showProblems: boolean;
  /** Called with the live text of the field that got focus (the preview scrolls to it). */
  onFocusText: (text: string) => void;
  /** The language being edited (Hindi and Marathi can be typed with English letters). */
  locale: Locale;
};

type FieldEditorProps = {
  /** The content key ("title") or, in a list, the item's place. */
  name: string;
  schema: unknown;
  value: unknown;
  /** What's live at the same place (to find it in the preview). */
  live: unknown;
  path: string[];
  onChange: (value: unknown) => void;
  context: FormContext;
};

const inputClass =
  "mt-1.5 w-full min-w-0 rounded-xl border border-border bg-bg px-3 py-2.5 text-base text-fg placeholder:text-muted/70 transition-colors sm:text-sm " +
  "focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-rose-500 dark:[color-scheme:dark]";

/** A friendly name for a content key. */
export const fieldLabel = (key: string, labels: Labels): string => labels.fields[key] ?? humanize(key);

/** A zod problem in plain words. */
const problemText = (issue: z.core.$ZodIssue, labels: Labels): string => {
  const p = labels.editor.problems;
  const last = String(issue.path.at(-1) ?? "");
  if (issue.code === "too_small") return issue.origin === "array" ? fillTemplate(p.tooFew, { min: Number(issue.minimum) }) : p.required;
  if (issue.code === "too_big") return fillTemplate(issue.origin === "array" ? p.tooMany : p.tooLong, { max: Number(issue.maximum) });
  if (issue.code === "invalid_format") return issue.format === "regex" ? p.link : issue.format === "date" ? p.date : p.other;
  if (issue.code === "invalid_type") return p.required;
  if (issue.code === "custom" && last === "titleHighlight") return p.highlight;
  return p.other;
};

function Problem({ issue, labels }: { issue: z.core.$ZodIssue | undefined; labels: Labels }) {
  if (!issue) return null;
  return (
    <p role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">
      {problemText(issue, labels)}
    </p>
  );
}

/**
 * One value of a section's content as a form field, chosen from its schema:
 * text (one line or several, with a character count where there's a limit),
 * a link, a date, a number, a switch, a list of texts, a group of fields, or
 * a list of groups (add, reorder, remove). Codes and picture files aren't
 * shown. Focusing a field asks the preview to show where it is.
 */
export function FieldEditor({ name, schema, value, live, path, onChange, context }: FieldEditorProps) {
  const id = useId();
  const kind = kindOf(schema, name, value);
  const { labels, problems, showProblems } = context;
  const issue = showProblems ? problems.get(pathKey(path)) : undefined;
  // A name for this place first ("meta.title"), then for the key anywhere ("title").
  const label = /^\d+$/.test(name) ? fillTemplate(labels.editor.item, { count: Number(name) + 1 }) : (labels.fields[`${path.at(-2)}.${name}`] ?? fieldLabel(name, labels));
  const focus = () => context.onFocusText(typeof live === "string" ? live : typeof value === "string" ? value : "");

  if (kind === "hidden") return null;

  if (kind === "boolean") {
    return (
      <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg px-3 py-2.5">
        <span className="text-sm font-medium text-fg">{label}</span>
        <Switch checked={value === true} onChange={onChange} label={label} />
      </label>
    );
  }

  if (kind === "number") {
    return (
      <label className="block" htmlFor={id}>
        <span className="text-sm font-medium text-fg">{label}</span>
        <input
          id={id}
          inputMode="numeric"
          value={typeof value === "number" ? String(value) : ""}
          onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, "").slice(0, 4)) || 0)}
          aria-invalid={issue ? true : undefined}
          className={cn(inputClass, "w-28")}
        />
        <Problem issue={issue} labels={labels} />
      </label>
    );
  }

  if (kind === "date" || kind === "link" || kind === "text" || kind === "longtext") {
    const text = typeof value === "string" ? value : "";
    const { max } = limitsOf(schema);
    return (
      <label className="block" htmlFor={id}>
        <span className="flex items-end justify-between gap-3">
          <span className="text-sm font-medium text-fg">{label}</span>
          {max !== undefined ? <span className={cn("text-xs tabular-nums", text.length > max ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{`${text.length}/${max}`}</span> : null}
        </span>
        {kind === "longtext" ? (
          <SmartText
            id={id}
            value={text}
            onChange={onChange}
            language={context.locale}
            rows={Math.min(8, Math.max(2, Math.ceil(text.length / 70) + 1))}
            onFocus={focus}
            aria-invalid={issue ? true : undefined}
            className={cn(inputClass, "resize-y leading-relaxed")}
          />
        ) : kind === "link" ? (
          <span className="relative block">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 mt-[3px] size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input id={id} value={text} onChange={(event) => onChange(event.target.value.trim())} aria-invalid={issue ? true : undefined} className={cn(inputClass, "pl-9 font-mono text-sm")} />
          </span>
        ) : kind === "date" ? (
          <input id={id} type="date" value={text} onFocus={focus} onChange={(event) => onChange(event.target.value)} aria-invalid={issue ? true : undefined} className={cn(inputClass, "w-48")} />
        ) : (
          <SmartText single id={id} value={text} onChange={onChange} language={context.locale} onFocus={focus} aria-invalid={issue ? true : undefined} className={inputClass} />
        )}
        {kind === "link" && !issue ? <span className="mt-1 block text-xs text-muted">{labels.editor.linkHint}</span> : null}
        <Problem issue={issue} labels={labels} />
      </label>
    );
  }

  if (kind === "list") {
    const items = Array.isArray(value) ? value.map((item) => (typeof item === "string" ? item : "")) : [];
    const { max } = limitsOf(schema);
    return (
      <div>
        <ListEditor
          label={label}
          items={items.length > 0 ? items : [""]}
          onChange={onChange}
          itemLabel={labels.editor.item}
          addLabel={labels.editor.add}
          labels={{ remove: labels.editor.remove, moveUp: labels.editor.moveItemUp, moveDown: labels.editor.moveItemDown }}
          multiline={name === "paragraphs"}
          invalid={showProblems}
          max={max ?? 20}
          language={context.locale}
        />
        <Problem issue={issue} labels={labels} />
      </div>
    );
  }

  if (kind === "group") {
    const entries = value && typeof value === "object" ? Object.entries(value as Record<string, unknown>) : [];
    const liveObject = live && typeof live === "object" ? (live as Record<string, unknown>) : {};
    const fields = entries.filter(([key, item]) => kindOf(childSchema(schema, key), key, item) !== "hidden");
    if (fields.length === 0) return null;
    return (
      <fieldset className="rounded-2xl border border-border/80 bg-subtle/40 p-3 sm:p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent-ink">{label}</legend>
        <div className="space-y-4">
          {fields.map(([key, item]) => (
            <FieldEditor
              key={key}
              name={key}
              schema={childSchema(schema, key)}
              value={item}
              live={liveObject[key]}
              path={[...path, key]}
              onChange={(next) => onChange({ ...(value as Record<string, unknown>), [key]: next })}
              context={context}
            />
          ))}
        </div>
        <Problem issue={issue} labels={labels} />
      </fieldset>
    );
  }

  return <GroupList name={name} label={label} schema={schema} value={value} live={live} path={path} onChange={onChange} context={context} issue={issue} />;
}

/** A list of groups (questions, steps, policy parts…): each a card that opens, moves and goes; more can be added. */
function GroupList({
  name,
  label,
  schema,
  value,
  live,
  path,
  onChange,
  context,
  issue,
}: Omit<FieldEditorProps, "name"> & { name: string; label: string; issue: z.core.$ZodIssue | undefined }) {
  const items = Array.isArray(value) ? value : [];
  const liveItems = Array.isArray(live) ? live : [];
  const { min = 0, max = 30 } = limitsOf(schema);
  const [open, setOpen] = useState<Set<number>>(() => new Set(items.length <= 3 ? items.map((_, index) => index) : []));
  const { labels } = context;

  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    setOpen(new Set([...open].map((at) => (at === index ? index + by : at === index + by ? index : at))));
    onChange(next);
  };
  const remove = (index: number) => {
    setOpen(new Set([...open].filter((at) => at !== index).map((at) => (at > index ? at - 1 : at))));
    onChange(items.filter((_, at) => at !== index));
  };
  const add = () => {
    const blank = blankLike(items[0] ?? {}, childSchema(schema, 0));
    setOpen(new Set([...open, items.length]));
    onChange([...items, blank]);
  };

  /** The card's title: its first words. */
  const titleOf = (item: unknown, index: number) => {
    const first = item && typeof item === "object" ? Object.values(item as Record<string, unknown>).find((entry) => typeof entry === "string" && entry.trim()) : null;
    return typeof first === "string" ? first : `${fieldLabel(name, labels)} ${index + 1}`;
  };

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent-ink">{label}</p>
      <ol className="mt-2 space-y-2">
        {items.map((item, index) => {
          const shown = open.has(index);
          return (
            <m.li key={index} layout="position" className="rounded-2xl border border-border bg-bg">
              <div className="flex items-center gap-1 p-1.5 pl-3">
                <button
                  type="button"
                  onClick={() => setOpen(new Set(shown ? [...open].filter((at) => at !== index) : [...open, index]))}
                  aria-expanded={shown}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-subtle text-[11px] font-semibold tabular-nums text-muted">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{titleOf(item, index)}</span>
                  <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", shown && "rotate-180")} aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`${labels.editor.moveItemUp}: ${titleOf(item, index)}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25"
                >
                  <ArrowUp className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`${labels.editor.moveItemDown}: ${titleOf(item, index)}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25"
                >
                  <ArrowDown className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={items.length <= Math.max(min, 1)}
                  onClick={() => remove(index)}
                  aria-label={`${labels.editor.remove}: ${titleOf(item, index)}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25 dark:hover:text-rose-300"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
              <AnimatePresence initial={false}>
                {shown ? (
                  <m.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.22, ease: EASE_OUT_SOFT }}
                    className="space-y-4 border-t border-border p-3 sm:p-4"
                  >
                    {item && typeof item === "object"
                      ? Object.entries(item as Record<string, unknown>).map(([key, entry]) => (
                          <FieldEditor
                            key={key}
                            name={key}
                            schema={childSchema(childSchema(schema, index), key)}
                            value={entry}
                            live={(liveItems[index] as Record<string, unknown> | undefined)?.[key]}
                            path={[...path, String(index), key]}
                            onChange={(next) => onChange(items.map((current, at) => (at === index ? { ...(current as Record<string, unknown>), [key]: next } : current)))}
                            context={context}
                          />
                        ))
                      : null}
                  </m.div>
                ) : null}
              </AnimatePresence>
            </m.li>
          );
        })}
      </ol>
      {items.length < max ? (
        <button
          type="button"
          onClick={add}
          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="size-4" aria-hidden />
          {labels.editor.add}
        </button>
      ) : null}
      <Problem issue={issue} labels={labels} />
    </div>
  );
}
