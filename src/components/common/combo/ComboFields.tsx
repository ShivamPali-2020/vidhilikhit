"use client";

import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { PlaceSearch } from "@/components/common/astro/PlaceSearch";
import { DateSelect } from "@/components/common/form/DateSelect";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { TimeSelect } from "@/components/common/form/TimeSelect";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { cleanAnswer, wordsIn } from "@/lib/combos/combo";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ComboField, ComboFormItem, ComboSection, GeoPlace, Locale, UiDictionary } from "@/types";

/** A combo's answers while they're being filled in: text, a date, a time, or a chosen place. */
export type ComboDraft = Record<string, string | GeoPlace | null>;

/** The words the form needs besides Siddhesh's own questions. */
export type ComboFieldLabels = {
  form: UiDictionary["tools"]["form"];
  required: string;
  optional: string;
  /** "{done} of {total} filled", on an accordion section. */
  filled: string;
};

type ComboFieldsProps = {
  form: readonly ComboFormItem[];
  value: ComboDraft;
  onChange: (value: ComboDraft) => void;
  labels: ComboFieldLabels;
  locale: Locale;
  /** Show what's missing (after "Continue"): required ones empty, and accordions holding one open. */
  showErrors?: boolean;
  /** Every question optional (the dashboard's New booking). */
  allOptional?: boolean;
};

const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";
/** Dates on a combo's form: births long ago up to plans a few years ahead. */
const DATE_RANGE = { min: "1900-01-01", max: `${new Date().getFullYear() + 5}-12-31` };

/** Whether a field's answer is there and right. */
const filled = (field: ComboField, value: ComboDraft) => cleanAnswer(field, value[field.id] ?? null) !== null;

/** The draft as the booking sends it: the answers given, by field id. */
export const answersFrom = (value: ComboDraft): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, answer]) => answer !== null && answer !== ""));

/**
 * A combo's form as the client fills it (and the dashboard previews it):
 * Siddhesh's questions in order, a date, a time, one line, a paragraph or a
 * place (the Kundli tools' search), in the page's language (English where
 * he left one empty). A section is a titled group; shown as an accordion it
 * opens with a tap, says how much of it is filled, and opens by itself when
 * something in it is missing.
 */
export function ComboFields({ form, value, onChange, labels, locale, showErrors = false, allOptional = false }: ComboFieldsProps) {
  const set = (id: string, answer: string | GeoPlace | null) => onChange({ ...value, [id]: answer });
  const required = (field: ComboField) => field.required && !allOptional;
  const missing = (field: ComboField) => showErrors && required(field) && !filled(field, value);

  const fieldFor = (field: ComboField) => (
    <FieldRow key={field.id} field={field} value={value[field.id] ?? null} onChange={(answer) => set(field.id, answer)} labels={labels} locale={locale} required={required(field)} missing={missing(field)} />
  );

  return (
    <div className="space-y-5">
      {form.map((item) =>
        item.type === "section" ? (
          <Section key={item.id} section={item} locale={locale} labels={labels} done={item.fields.filter((field) => filled(field, value)).length} forceOpen={item.fields.some(missing)}>
            {item.fields.map(fieldFor)}
          </Section>
        ) : (
          fieldFor(item)
        ),
      )}
    </div>
  );
}

function FieldRow({
  field,
  value,
  onChange,
  labels,
  locale,
  required,
  missing,
}: {
  field: ComboField;
  value: string | GeoPlace | null;
  onChange: (value: string | GeoPlace | null) => void;
  labels: ComboFieldLabels;
  locale: Locale;
  required: boolean;
  missing: boolean;
}) {
  const id = useId();
  const label = wordsIn(field.label, locale);
  const text = typeof value === "string" ? value : "";
  const title = (
    <>
      {label}
      {!required ? <span className="ml-1.5 text-xs font-normal text-muted">({labels.optional})</span> : null}
    </>
  );
  const error = missing ? <p className={errorClass}>{labels.required}</p> : null;

  if (field.type === "location") {
    return (
      <div>
        <PlaceSearch id={id} value={typeof value === "object" ? value : null} onChange={onChange} labels={labels.form} invalid={missing} label={required ? label : `${label} (${labels.optional})`} />
      </div>
    );
  }
  if (field.type === "date" || field.type === "time") {
    return (
      <fieldset className="min-w-0">
        <legend className={labelClass}>{title}</legend>
        <div className="mt-1.5">
          {field.type === "date" ? (
            <DateSelect value={text} onChange={onChange} locale={locale} labels={labels.form.picker} min={DATE_RANGE.min} max={DATE_RANGE.max} invalid={missing} />
          ) : (
            <TimeSelect value={text} onChange={onChange} labels={labels.form.picker} invalid={missing} />
          )}
        </div>
        {error}
      </fieldset>
    );
  }
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {title}
      </label>
      {field.type === "textarea" ? (
        <textarea id={id} value={text} onChange={(event) => onChange(event.target.value)} maxLength={2000} rows={4} aria-invalid={missing || undefined} className={cn(fieldClass, "min-h-28 resize-y leading-relaxed")} />
      ) : (
        <input id={id} value={text} onChange={(event) => onChange(event.target.value)} maxLength={200} aria-invalid={missing || undefined} className={fieldClass} />
      )}
      {error}
    </div>
  );
}

function Section({
  section,
  locale,
  labels,
  done,
  forceOpen,
  children,
}: {
  section: ComboSection;
  locale: Locale;
  labels: ComboFieldLabels;
  done: number;
  forceOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const title = wordsIn(section.title, locale);
  const total = section.fields.length;
  const complete = total > 0 && done === total;

  if (!section.accordion) {
    return (
      <fieldset className="min-w-0 rounded-2xl border border-border p-4">
        <legend className="px-1 font-display font-semibold text-fg">{title}</legend>
        <div className="space-y-5">{children}</div>
      </fieldset>
    );
  }

  const shown = open || forceOpen;
  return (
    <div className={cn("rounded-2xl border transition-colors duration-300", shown ? "border-primary/40" : "border-border")}>
      <button
        type="button"
        onClick={() => setOpen(!shown)}
        aria-expanded={shown}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors", complete ? "bg-emerald-600 text-white" : "bg-subtle text-accent-ink ring-1 ring-border")}>
          {complete ? <Check className="size-4" aria-hidden /> : done}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-semibold text-fg">{title}</span>
          {total > 0 ? <span className="block text-xs text-muted">{fillTemplate(labels.filled, { done, total })}</span> : null}
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-accent-ink transition-transform duration-300", shown && "rotate-180")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {shown ? (
          <m.div id={panelId} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE_OUT_SOFT }} className="overflow-hidden">
            <div className="space-y-5 px-4 pb-4 pt-1">{children}</div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
