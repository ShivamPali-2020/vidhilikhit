import { minutesOf, WEEK_ORDER } from "@/lib/dashboard/hours";
import type { BookingRules, ComboField, ComboFieldType, ComboFormItem, ComboSection, ComboWords, ServiceText } from "@/types";
import { fieldsOf, sectionsOf } from "@/lib/combos/combo";

/**
 * The combo editor's helpers (docs/dashboard/SKILL.md → Combos): ideas to
 * start from, new fields and sections, the price helpers and whether a length
 * fits Siddhesh's hours. Pure, so they're tested.
 */

/** A question in an idea: [type, English label, required]. */
export type IdeaField = [ComboFieldType, string, boolean];

/** A ready-made combo from `dashboard.json` → `services.combo.ideas.list`. */
export type ComboIdea = {
  key: string;
  name: string;
  summary: string;
  includes: string[];
  ribbon: string;
  consultations: number;
  durationMinutes: number;
  form: (IdeaField | { section: string; accordion: boolean; fields: IdeaField[] })[];
};

/** A short id no other field or section in the form has ("f-k3x9q2"). */
export const newId = (prefix: "f" | "s", form: readonly ComboFormItem[], random: () => number = Math.random): string => {
  const taken = new Set([...form.map((item) => item.id), ...fieldsOf(form).map((field) => field.id)]);
  for (;;) {
    const id = `${prefix}-${Math.floor(random() * 36 ** 6)
      .toString(36)
      .padStart(6, "0")}`;
    if (!taken.has(id)) return id;
  }
};

/** A new question of a type, with its suggested English words. */
export const newField = (type: ComboFieldType, label: string, form: readonly ComboFormItem[], required = true): ComboField => ({
  id: newId("f", form),
  type,
  label: { en: label },
  required,
});

/** Several new questions at once, with ids unique among them too. */
const newFields = (specs: readonly IdeaField[], form: ComboFormItem[]): ComboField[] => {
  const made: ComboField[] = [];
  for (const [type, label, required] of specs) made.push(newField(type, label, [...form, ...made], required));
  return made;
};

/** A new section holding questions. */
export const newSection = (title: string, accordion: boolean, specs: readonly IdeaField[], form: readonly ComboFormItem[]): ComboSection => {
  const id = newId("s", form);
  const fields = newFields(specs, [...form, { id, type: "section", title: { en: title }, accordion, fields: [] }]);
  return { id, type: "section", title: { en: title }, accordion, fields };
};

/** An idea's form with fresh ids. */
export const ideaForm = (idea: Pick<ComboIdea, "form">): ComboFormItem[] => {
  const form: ComboFormItem[] = [];
  for (const item of idea.form) {
    if (Array.isArray(item)) form.push(...newFields([item], form));
    else form.push(newSection(item.section, item.accordion, item.fields, form));
  }
  return form;
};

/** An idea's English words. */
export const ideaText = (idea: ComboIdea): ServiceText => ({ name: idea.name, summary: idea.summary, description: [], includes: [...idea.includes], keepReady: [] });

/** "Person 2" → "Person 3"; a title without a number gets " 2". */
export const nextTitle = (title: string): string => {
  const match = /^(.*?)(\d+)$/.exec(title.trim());
  return match ? `${match[1]}${Number(match[2]) + 1}` : `${title.trim()} 2`;
};

/** The words of a section's copy: every language's title moved on by one. */
const nextWords = (words: ComboWords): ComboWords => ({
  en: nextTitle(words.en),
  ...(words.hi ? { hi: nextTitle(words.hi) } : {}),
  ...(words.mr ? { mr: nextTitle(words.mr) } : {}),
});

/** A copy of a section, placed after it: the next number in its title, its questions with new ids. */
export const duplicateSection = (form: readonly ComboFormItem[], sectionId: string): ComboFormItem[] => {
  const index = form.findIndex((item) => item.id === sectionId);
  const section = form[index];
  if (!section || section.type !== "section") return [...form];
  const id = newId("s", form);
  const fields: ComboField[] = [];
  for (const field of section.fields) fields.push({ ...field, id: newId("f", [...form, ...fields]) });
  const copy: ComboSection = { ...section, id, title: nextWords(section.title), fields };
  return [...form.slice(0, index + 1), copy, ...form.slice(index + 1)];
};

/** The number for the next "Person N" section (one more than the sections there are). */
export const nextPersonNumber = (form: readonly ComboFormItem[]): number => sectionsOf(form).length + 1;

/** A price that much below Worth, in whole rupees (at least ₹1). */
export const priceAtDiscount = (worthInr: number, percent: number): number => Math.max(1, Math.round((worthInr * (100 - percent)) / 100));

/** The nearest price ending in 99 at or below it (₹10,348 → ₹10,299; ₹10,000 → ₹9,999). */
export const endIn99 = (priceInr: number): number => {
  if (priceInr < 100) return Math.max(1, priceInr);
  const down = Math.floor((priceInr + 1) / 100) * 100 - 1;
  return down >= 99 ? down : 99;
};

/** What share of Worth the price saves, rounded (0 when Worth isn't above it). */
export const savingPercent = (worthInr: number | undefined, priceInr: number): number =>
  worthInr && worthInr > priceInr && priceInr > 0 ? Math.round(((worthInr - priceInr) / worthInr) * 100) : 0;

/** One weekday's longest open stretch, in minutes (0 when closed). */
export type DayStretch = { weekday: number; longest: number };

/** Each weekday's longest open stretch (Monday first), from the opening hours. */
export const longestStretches = (hours: BookingRules["hours"]): DayStretch[] =>
  WEEK_ORDER.map((weekday) => ({
    weekday,
    longest: Math.max(0, ...hours[weekday].map(([open, close]) => minutesOf(close) - minutesOf(open))),
  }));

/** How many open days have a stretch long enough for the sitting. */
export const fitsHours = (stretches: readonly DayStretch[], minutes: number): { open: number; fits: number } => ({
  open: stretches.filter((day) => day.longest > 0).length,
  fits: stretches.filter((day) => day.longest > 0 && day.longest >= minutes).length,
});
