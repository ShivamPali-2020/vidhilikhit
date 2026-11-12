"use client";

import { AlignLeft, ArrowDown, ArrowUp, CalendarDays, Clock, Copy, FolderPlus, MapPin, Sparkles, Type, UserRound, X, type LucideIcon } from "lucide-react";
import { m } from "motion/react";
import { COMBO_LIMITS, fieldsOf, sectionsOf } from "@/lib/combos/combo";
import { duplicateSection, newField, newSection, nextPersonNumber } from "@/lib/dashboard/combo-draft";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ComboField, ComboFieldType, ComboFormItem, ComboSection, ComboWords, Locale } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type Labels = DashboardContent["services"]["combo"]["form"];

const TYPE_ICONS: Record<ComboFieldType, LucideIcon> = { date: CalendarDays, time: Clock, text: Type, textarea: AlignLeft, location: MapPin };
const TYPES: ComboFieldType[] = ["date", "time", "text", "textarea", "location"];

const inputClass =
  "h-11 w-full min-w-0 rounded-xl border border-border bg-bg px-3 text-base text-fg placeholder:text-muted/70 transition-colors sm:text-sm " +
  "focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-rose-500";
const iconButton =
  "grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-25";

type FormBuilderProps = {
  form: ComboFormItem[];
  onChange: (form: ComboFormItem[]) => void;
  /** The language whose words are being edited (English shows beside the others). */
  language: Locale;
  labels: Labels;
  showProblems: boolean;
};

/** Words in one language changed: English is kept even when empty (it's required), the others dropped when empty. */
const withWords = (words: ComboWords, language: Locale, value: string): ComboWords => {
  if (language === "en") return { ...words, en: value };
  const next = { ...words };
  if (value.trim()) next[language] = value;
  else delete next[language];
  return next;
};

const swap = <T,>(list: readonly T[], index: number, by: -1 | 1): T[] => {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + by, 0, item);
  return next;
};

/**
 * A combo's booking form, built by Siddhesh: questions (a date, a time, a
 * text box, a text area or a place) on their own or in titled sections, each
 * section shown open or as an accordion. "Birth details" adds a "Person N"
 * section with the four usual questions; Duplicate copies a section as the
 * next person. Questions move up and down, in and out of sections, and are
 * removed with Undo. The words are edited in the language chosen above.
 */
export function FormBuilder({ form, onChange, language, labels: f, showProblems }: FormBuilderProps) {
  const toast = useToast();
  const fieldCount = fieldsOf(form).length;
  const sectionCount = sectionsOf(form).length;
  const fieldsFull = fieldCount >= COMBO_LIMITS.maxFields;
  const sectionsFull = sectionCount >= COMBO_LIMITS.maxSections;

  const addField = (type: ComboFieldType, sectionId?: string) => {
    if (fieldsFull) return;
    const field = newField(type, f.newLabels[type], form, true);
    onChange(sectionId ? form.map((item) => (item.id === sectionId && item.type === "section" ? { ...item, fields: [...item.fields, field] } : item)) : [...form, field]);
  };
  const addBirth = () => {
    if (sectionsFull || fieldCount + 4 > COMBO_LIMITS.maxFields) return;
    const b = f.birthFields;
    const title = fillTemplate(f.birthSection, { n: nextPersonNumber(form) });
    // The first person's details show open; later ones as accordions, so the form stays short.
    const accordion = sectionCount > 0;
    onChange([...form, newSection(title, accordion, [["text", b.name, true], ["date", b.date, true], ["time", b.time, true], ["location", b.place, true]], form)]);
  };
  const addSection = () => {
    if (sectionsFull) return;
    onChange([...form, newSection(f.newSection, false, [], form)]);
  };

  const removeWithUndo = (next: ComboFormItem[], name: string) => {
    const before = form;
    onChange(next);
    toast({ text: fillTemplate(f.removed, { name }), action: { label: f.undo, run: () => onChange(before) } });
  };

  const updateField = (id: string, change: Partial<ComboField>) =>
    onChange(
      form.map((item) =>
        item.type === "section"
          ? { ...item, fields: item.fields.map((field) => (field.id === id ? { ...field, ...change } : field)) }
          : item.id === id
            ? { ...item, ...change }
            : item,
      ),
    );
  const updateSection = (id: string, change: Partial<ComboSection>) => onChange(form.map((item) => (item.id === id && item.type === "section" ? { ...item, ...change } : item)));

  /** Takes a question out of wherever it is and puts it at the end of a section (or of the form). */
  const moveTo = (field: ComboField, sectionId: string | null) => {
    const without = form
      .filter((item) => item.id !== field.id)
      .map((item) => (item.type === "section" ? { ...item, fields: item.fields.filter((other) => other.id !== field.id) } : item));
    onChange(sectionId ? without.map((item) => (item.id === sectionId && item.type === "section" ? { ...item, fields: [...item.fields, field] } : item)) : [...without, field]);
  };

  const sections = sectionsOf(form);
  const words = (value: ComboWords) => (language === "en" ? value.en : (value[language] ?? ""));

  const fieldCard = (field: ComboField, place: { index: number; count: number; move: (by: -1 | 1) => void; sectionId: string | null }) => {
    const Icon = TYPE_ICONS[field.type];
    const label = words(field.label);
    const name = field.label.en || f.types[field.type];
    return (
      <m.li key={field.id} layout transition={{ type: "spring", stiffness: 500, damping: 40 }} className="rounded-2xl border border-border bg-surface p-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent-ink" title={f.types[field.type]}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <input
              value={label}
              onChange={(event) => updateField(field.id, { label: withWords(field.label, language, event.target.value.slice(0, COMBO_LIMITS.label)) })}
              placeholder={language === "en" ? f.newLabels[field.type] : field.label.en}
              aria-label={`${f.label}: ${f.types[field.type]}`}
              aria-invalid={(showProblems && !field.label.en.trim()) || undefined}
              className={inputClass}
            />
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>{f.types[field.type]}</span>
              {language !== "en" && field.label.en ? <span className="truncate">· {fillTemplate(f.english, { words: field.label.en })}</span> : null}
            </p>
          </div>
          <button type="button" onClick={() => removeWithUndo(form.filter((item) => item.id !== field.id).map((item) => (item.type === "section" ? { ...item, fields: item.fields.filter((other) => other.id !== field.id) } : item)), name)} aria-label={`${f.remove}: ${name}`} className={iconButton}>
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-[3.25rem]">
          <button
            type="button"
            aria-pressed={field.required}
            onClick={() => updateField(field.id, { required: !field.required })}
            className={cn(
              "h-8 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              field.required ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-muted hover:text-fg",
            )}
          >
            {field.required ? f.required : f.optional}
          </button>
          {sections.length > 0 ? (
            <label className="inline-flex items-center gap-1.5 text-xs text-muted">
              {f.moveTo}
              <select
                value={place.sectionId ?? ""}
                onChange={(event) => moveTo(field, event.target.value || null)}
                className="h-8 max-w-[11rem] rounded-full border border-border bg-bg px-2 text-xs text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                <option value="">{f.noSection}</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.title.en || f.newSection}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <span className="ml-auto flex">
            <button type="button" disabled={place.index === 0} onClick={() => place.move(-1)} aria-label={`${f.moveUp}: ${name}`} className={iconButton}>
              <ArrowUp className="size-3.5" aria-hidden />
            </button>
            <button type="button" disabled={place.index === place.count - 1} onClick={() => place.move(1)} aria-label={`${f.moveDown}: ${name}`} className={iconButton}>
              <ArrowDown className="size-3.5" aria-hidden />
            </button>
          </span>
        </div>
      </m.li>
    );
  };

  const palette = (sectionId?: string) => (
    <div className={cn("grid gap-2", sectionId ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-1 sm:grid-cols-2")}>
      {TYPES.map((type) => {
        const Icon = TYPE_ICONS[type];
        return (
          <button
            key={type}
            type="button"
            disabled={fieldsFull}
            onClick={() => addField(type, sectionId)}
            className={cn(
              "group flex items-center gap-2.5 rounded-2xl border border-border bg-bg text-left transition-all hover:-translate-y-0.5 hover:border-accent-ink/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40",
              sectionId ? "flex-col justify-center px-2 py-2.5 text-center" : "px-3 py-2.5",
            )}
          >
            <Icon className="size-5 shrink-0 text-accent-ink transition-transform group-hover:scale-110" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-fg">{f.types[type]}</span>
              {sectionId ? null : <span className="block truncate text-xs text-muted">{f.typeHints[type]}</span>}
            </span>
          </button>
        );
      })}
      {sectionId ? null : (
        <>
          <button
            type="button"
            disabled={sectionsFull || fieldCount + 4 > COMBO_LIMITS.maxFields}
            onClick={addBirth}
            className="group flex items-center gap-2.5 rounded-2xl border border-accent-ink/40 bg-accent/10 px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40"
          >
            <UserRound className="size-5 shrink-0 text-accent-ink transition-transform group-hover:scale-110" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-fg">{f.birth}</span>
              <span className="block text-xs leading-snug text-muted">{f.birthHint}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={sectionsFull}
            onClick={addSection}
            className="group flex items-center gap-2.5 rounded-2xl border border-dashed border-border bg-bg px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40"
          >
            <FolderPlus className="size-5 shrink-0 text-accent-ink transition-transform group-hover:scale-110" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-fg">{f.section}</span>
              <span className="block truncate text-xs text-muted">{f.sectionHint}</span>
            </span>
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("rounded-full px-3 py-1 text-xs font-semibold tabular-nums", fieldsFull ? "bg-accent/15 text-accent-ink" : "bg-subtle text-muted")}>
          {fillTemplate(f.count, { count: fieldCount, max: COMBO_LIMITS.maxFields })}
        </span>
        {showProblems && fieldsOf(form).some((field) => !field.label.en.trim()) ? <span className="text-xs text-rose-700 dark:text-rose-300">{f.missingWords}</span> : null}
      </div>

      {form.length === 0 ? (
        <p className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">
          <Sparkles className="size-4 shrink-0 text-accent-ink" aria-hidden />
          {f.empty}
        </p>
      ) : (
        <ul className="space-y-3">
          {form.map((item, index) => {
            const move = (by: -1 | 1) => onChange(swap(form, index, by));
            if (item.type !== "section") return fieldCard(item, { index, count: form.length, move, sectionId: null });
            const title = words(item.title);
            const name = item.title.en || f.newSection;
            return (
              <m.li key={item.id} layout transition={{ type: "spring", stiffness: 500, damping: 40 }} className="rounded-3xl border border-accent-ink/30 bg-accent/[0.04] p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={title}
                    onChange={(event) => updateSection(item.id, { title: withWords(item.title, language, event.target.value.slice(0, COMBO_LIMITS.label)) })}
                    placeholder={language === "en" ? f.newSection : item.title.en}
                    aria-label={f.sectionTitle}
                    aria-invalid={(showProblems && !item.title.en.trim()) || undefined}
                    className={cn(inputClass, "min-w-[10rem] flex-1 font-display text-base font-semibold sm:text-base")}
                  />
                  <span className="flex">
                    <button type="button" disabled={index === 0} onClick={() => move(-1)} aria-label={`${f.moveUp}: ${name}`} className={iconButton}>
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button type="button" disabled={index === form.length - 1} onClick={() => move(1)} aria-label={`${f.moveDown}: ${name}`} className={iconButton}>
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      disabled={sectionsFull || fieldCount + item.fields.length > COMBO_LIMITS.maxFields}
                      onClick={() => onChange(duplicateSection(form, item.id))}
                      aria-label={`${f.duplicate}: ${name}`}
                      title={f.duplicate}
                      className={iconButton}
                    >
                      <Copy className="size-3.5" aria-hidden />
                    </button>
                    <button type="button" onClick={() => removeWithUndo(form.filter((other) => other.id !== item.id), name)} aria-label={`${f.remove}: ${name}`} className={iconButton}>
                      <X className="size-4" aria-hidden />
                    </button>
                  </span>
                </div>
                {language !== "en" && item.title.en ? <p className="mt-1 text-xs text-muted">{fillTemplate(f.english, { words: item.title.en })}</p> : null}
                <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface px-3 py-2.5">
                  <span>
                    <span className="block text-sm font-medium text-fg">{f.accordion}</span>
                    <span className="block text-xs text-muted">{f.accordionHint}</span>
                  </span>
                  <Switch checked={item.accordion} onChange={(accordion) => updateSection(item.id, { accordion })} label={`${f.accordion}: ${name}`} />
                </label>
                {item.fields.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {item.fields.map((field, inner) =>
                      fieldCard(field, {
                        index: inner,
                        count: item.fields.length,
                        move: (by) => updateSection(item.id, { fields: swap(item.fields, inner, by) }),
                        sectionId: item.id,
                      }),
                    )}
                  </ul>
                ) : null}
                <p className="mb-2 mt-3 text-xs font-semibold uppercase tracking-wide text-muted">{f.addHere}</p>
                {palette(item.id)}
              </m.li>
            );
          })}
        </ul>
      )}

      <div className="rounded-3xl border border-border bg-subtle/40 p-3 sm:p-4">
        <p className="mb-3 text-sm font-semibold text-fg">{f.add}</p>
        {palette()}
        {fieldsFull || sectionsFull ? <p className="mt-2 text-xs text-muted">{f.full}</p> : null}
      </div>
    </div>
  );
}
