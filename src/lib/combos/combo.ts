import type { ComboConfig, ComboField, ComboFieldType, ComboFormItem, ComboSection, ComboWords } from "../../types/service.ts";

/**
 * Combos (docs/catalogs/SKILL.md → Combos): several consultations in one
 * sitting that Siddhesh sets up in the dashboard, each with its own form.
 * The rules for a combo and for the answers to its form live here. Pure and
 * self-contained (relative imports only), so the dashboard, the website, the
 * build and the backend all agree.
 */

/** What a combo and its form may hold. */
export const COMBO_LIMITS = {
  minConsultations: 2,
  maxConsultations: 10,
  maxFields: 20,
  maxSections: 6,
  /** Single consultations a combo can list as its parts. */
  maxParts: 10,
  label: 80,
  ribbon: 20,
  text: 200,
  textarea: 2000,
} as const;

export const COMBO_FIELD_TYPES = ["date", "time", "text", "textarea", "location"] as const satisfies readonly ComboFieldType[];

const LOCALES = ["en", "hi", "mr"] as const;
type Lang = (typeof LOCALES)[number];

/** Field and section ids: short, lowercase, stable. */
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** A consultation's slug (the same rule as `SLUG` in service-overrides). */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A place as the form keeps it (the same shape as the Kundli tools' places). */
export type ComboPlace = { name: string; latitude: number; longitude: number; timeZone: string };

/** One answer: "YYYY-MM-DD", "HH:MM", text, or a place. */
export type ComboAnswer = string | ComboPlace;

/** A combo's answers, by field id (`bookings.details.answers`). */
export type ComboAnswers = Record<string, ComboAnswer>;

/** What a booking keeps of its combo (`bookings.combo`): how many consultations, and the form as it was. */
export type ComboSnapshot = { consultations: number; form: ComboFormItem[] };

/** Words in one language, English where that one is empty. */
export const wordsIn = (words: ComboWords | undefined, locale: string): string => {
  if (!words) return "";
  const own = locale === "hi" || locale === "mr" ? words[locale]?.trim() : undefined;
  return own || words.en.trim();
};

const cleanWords = (raw: unknown, max: number): ComboWords | null => {
  if (!isObject(raw) || typeof raw.en !== "string" || !raw.en.trim()) return null;
  const words: ComboWords = { en: raw.en.trim().slice(0, max) };
  for (const locale of ["hi", "mr"] as const) {
    const value = raw[locale];
    if (typeof value === "string" && value.trim()) words[locale] = value.trim().slice(0, max);
  }
  return words;
};

const cleanField = (raw: unknown): ComboField | null => {
  if (!isObject(raw) || typeof raw.id !== "string" || !ID.test(raw.id)) return null;
  if (!(COMBO_FIELD_TYPES as readonly unknown[]).includes(raw.type)) return null;
  const label = cleanWords(raw.label, COMBO_LIMITS.label);
  if (!label) return null;
  return { id: raw.id, type: raw.type as ComboFieldType, label, required: raw.required === true };
};

/** A combo's form with anything invalid left out (ids kept unique, at most 20 fields and 6 sections). */
export const cleanForm = (raw: unknown): ComboFormItem[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  let fields = 0;
  let sections = 0;
  const unique = (id: string) => (seen.has(id) ? false : (seen.add(id), true));
  const form: ComboFormItem[] = [];
  for (const item of raw) {
    if (isObject(item) && item.type === "section") {
      const title = cleanWords(item.title, COMBO_LIMITS.label);
      if (typeof item.id !== "string" || !ID.test(item.id) || !title || sections >= COMBO_LIMITS.maxSections || !unique(item.id)) continue;
      const inside: ComboField[] = [];
      for (const rawField of Array.isArray(item.fields) ? item.fields : []) {
        const field = cleanField(rawField);
        if (field && fields < COMBO_LIMITS.maxFields && unique(field.id)) {
          inside.push(field);
          fields += 1;
        }
      }
      sections += 1;
      form.push({ id: item.id, type: "section", title, accordion: item.accordion === true, fields: inside });
      continue;
    }
    const field = cleanField(item);
    if (field && fields < COMBO_LIMITS.maxFields && unique(field.id)) {
      form.push(field);
      fields += 1;
    }
  }
  return form;
};

const wholeBetween = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** A combo's settings with anything invalid left out, or null when it isn't a combo. */
export const cleanCombo = (raw: unknown): ComboConfig | null => {
  if (!isObject(raw) || !wholeBetween(raw.consultations, COMBO_LIMITS.minConsultations, COMBO_LIMITS.maxConsultations)) return null;
  const combo: ComboConfig = { consultations: raw.consultations, form: cleanForm(raw.form) };
  if (wholeBetween(raw.worthInr, 1, 10_000_000)) combo.worthInr = raw.worthInr;
  const ribbon = cleanWords(raw.ribbon, COMBO_LIMITS.ribbon);
  if (ribbon) combo.ribbon = ribbon;
  if (Array.isArray(raw.parts)) {
    const parts = [...new Set(raw.parts.filter((slug): slug is string => typeof slug === "string" && slug.length <= 80 && SLUG.test(slug)))].slice(0, COMBO_LIMITS.maxParts);
    if (parts.length > 0) combo.parts = parts;
  }
  return combo;
};

/** A price the Worth can be worked out from: a consultation's slug, price, and whether it's a combo or hidden. */
export type WorthSource = { slug: string; priceInr: number; combo?: unknown; hidden?: boolean };

/**
 * A combo's Worth: with parts listed, their current prices added up (only
 * single consultations that are shown count, so it's always a price a client
 * could pay); else the typed `worthInr`; undefined when there's neither.
 */
export const comboWorth = (combo: Pick<ComboConfig, "worthInr" | "parts">, services: readonly WorthSource[]): number | undefined => {
  if (combo.parts?.length) {
    const prices = combo.parts.flatMap((slug) => {
      const part = services.find((service) => service.slug === slug);
      return part && !part.combo && !part.hidden ? [part.priceInr] : [];
    });
    if (prices.length > 0) return prices.reduce((sum, price) => sum + price, 0);
  }
  return combo.worthInr;
};

/** Every combo with its Worth worked out from its parts (`comboWorth`); other consultations unchanged. */
export const withComboWorth = <T extends WorthSource & { combo?: ComboConfig }>(services: readonly T[]): T[] =>
  services.map((service) => {
    if (!service.combo?.parts?.length) return service;
    const worthInr = comboWorth(service.combo, services);
    const combo: ComboConfig = { ...service.combo };
    if (worthInr === undefined) delete combo.worthInr;
    else combo.worthInr = worthInr;
    return { ...service, combo };
  });

/** A single consultation's extra questions kept on a booking (`bookings.questions`), or null when it has none. */
export const questionsOf = (raw: unknown): ComboFormItem[] | null => {
  const form = cleanForm(raw);
  return form.length > 0 ? form : null;
};

/** Every field of a form, sections opened up, in order. */
export const fieldsOf = (form: readonly ComboFormItem[]): ComboField[] => form.flatMap((item) => (item.type === "section" ? item.fields : [item]));

/** The sections of a form. */
export const sectionsOf = (form: readonly ComboFormItem[]): ComboSection[] => form.filter((item): item is ComboSection => item.type === "section");

/** "Worth ₹X · Save ₹Y": the saving in rupees, or 0 when Worth isn't above the price. */
export const comboSaving = (combo: Pick<ComboConfig, "worthInr">, priceInr: number): number => Math.max(0, (combo.worthInr ?? 0) - priceInr);

const isPlace = (value: unknown): value is ComboPlace =>
  isObject(value) &&
  typeof value.name === "string" &&
  value.name.trim().length > 0 &&
  typeof value.latitude === "number" &&
  Math.abs(value.latitude) <= 90 &&
  typeof value.longitude === "number" &&
  Math.abs(value.longitude) <= 180 &&
  typeof value.timeZone === "string" &&
  value.timeZone.length > 0 &&
  value.timeZone.length <= 64;

const realDate = (value: string) => {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** One answer cleaned for its field, or null when it's empty or not the right kind. */
export const cleanAnswer = (field: Pick<ComboField, "type">, raw: unknown): ComboAnswer | null => {
  switch (field.type) {
    case "date":
      return typeof raw === "string" && realDate(raw) ? raw : null;
    case "time":
      return typeof raw === "string" && TIME.test(raw) ? raw : null;
    case "text":
    case "textarea": {
      if (typeof raw !== "string") return null;
      const text = raw.trim();
      return text && text.length <= COMBO_LIMITS[field.type] ? text : null;
    }
    case "location":
      return isPlace(raw) ? { name: raw.name.trim().slice(0, 200), latitude: raw.latitude, longitude: raw.longitude, timeZone: raw.timeZone } : null;
  }
};

/**
 * A form's answers checked: only its own fields, each the right kind, with
 * the required ones there (unless `requireAll` is false, as on the
 * dashboard's New booking). `missing` lists required fields left empty;
 * `invalid` those filled with something that isn't right (a text too long).
 */
export const checkAnswers = (
  form: readonly ComboFormItem[],
  raw: unknown,
  options: { requireAll?: boolean } = {},
): { ok: boolean; answers: ComboAnswers; missing: string[]; invalid: string[] } => {
  const given = isObject(raw) ? raw : {};
  const answers: ComboAnswers = {};
  const missing: string[] = [];
  const invalid: string[] = [];
  for (const field of fieldsOf(form)) {
    const value = given[field.id];
    const empty = value === undefined || value === null || (typeof value === "string" && !value.trim());
    const clean = empty ? null : cleanAnswer(field, value);
    if (clean !== null) answers[field.id] = clean;
    else if (!empty) invalid.push(field.id);
    else if (field.required && options.requireAll !== false) missing.push(field.id);
  }
  return { ok: missing.length === 0 && invalid.length === 0, answers, missing, invalid };
};

const intlLocale = (locale: string) => (locale === "hi" ? "hi-IN" : locale === "mr" ? "mr-IN" : "en-IN");

/** An answer in words: "12 May 1990", "2:30 pm", the text, or the place's name. */
export const answerText = (field: Pick<ComboField, "type">, value: ComboAnswer, locale: string): string => {
  if (typeof value !== "string") return value.name;
  if (field.type === "date" && realDate(value)) {
    return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" }).format(new Date(`${value}T00:00:00Z`));
  }
  if (field.type === "time" && TIME.test(value)) {
    const [hours, minutes] = value.split(":").map(Number);
    return new Intl.DateTimeFormat(intlLocale(locale), { hour: "numeric", minute: "2-digit", timeZone: "UTC", numberingSystem: "latn" }).format(new Date(Date.UTC(2000, 0, 1, hours, minutes)));
  }
  return value;
};

/** One row of a booking's answers: its section (if any), the question and the answer in words. */
export type AnswerRow = { section: string | null; label: string; value: string };

/** A booking's answers as rows, in the form's order (questions left empty are left out). */
export const answerRows = (form: readonly ComboFormItem[], raw: unknown, locale: string): AnswerRow[] => {
  const given = isObject(raw) ? raw : {};
  const rowFor = (field: ComboField, section: string | null): AnswerRow[] => {
    const value = cleanAnswer(field, given[field.id]);
    return value === null ? [] : [{ section, label: wordsIn(field.label, locale), value: answerText(field, value, locale) }];
  };
  return form.flatMap((item) => (item.type === "section" ? item.fields.flatMap((field) => rowFor(field, wordsIn(item.title, locale))) : rowFor(item, null)));
};

/** A booking's combo snapshot (`bookings.combo`), or null when it isn't one. */
export const snapshotOf = (raw: unknown): ComboSnapshot | null => {
  if (!isObject(raw) || !wholeBetween(raw.consultations, 1, COMBO_LIMITS.maxConsultations)) return null;
  return { consultations: raw.consultations, form: cleanForm(raw.form) };
};

/**
 * The refund the dashboard suggests when some of a combo's consultations
 * weren't done: what was paid, split evenly by consultation, for each one not
 * done, in whole rupees, never more than what's left to refund.
 */
export const comboRefund = (paidPaise: number, consultations: number, notDone: number, leftPaise: number): number => {
  if (!(paidPaise > 0) || consultations < 1 || notDone < 1) return 0;
  if (notDone >= consultations) return Math.max(0, Math.min(paidPaise, leftPaise));
  const each = Math.floor(paidPaise / consultations / 100) * 100;
  return Math.max(0, Math.min(each * Math.min(notDone, consultations), leftPaise));
};

/** Languages a combo's words can be in (for the editor's "Not translated" marks). */
export const comboLocales: readonly Lang[] = LOCALES;
