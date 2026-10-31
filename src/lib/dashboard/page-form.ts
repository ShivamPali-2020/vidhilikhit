import type { z } from "zod";

/**
 * How the page editor turns a section's zod schema into a form: what kind of
 * field each value gets, its limits, blank items for lists, and which words
 * changed (for the live preview). Codes (enums, literals, picture files) are
 * never shown, so an edit can't break how a section works.
 */

type Check = { _zod: { def: { check: string; minimum?: number; maximum?: number } } };
type Def = {
  type: string;
  innerType?: ZodLike;
  in?: ZodLike;
  element?: ZodLike;
  shape?: Record<string, ZodLike>;
  checks?: Check[];
  format?: string;
  entries?: Record<string, string>;
  values?: unknown[];
};
type ZodLike = { _zod: { def: Def } };

/** A field's kind in the form. */
export type FieldKind = "hidden" | "boolean" | "number" | "date" | "link" | "text" | "longtext" | "list" | "group" | "groups";

const defOf = (schema: unknown): Def | null => (schema && typeof schema === "object" && "_zod" in schema ? (schema as ZodLike)._zod.def : null);

/** The schema under optional, nullable, default, readonly, catch and pipe wrappers. */
export const unwrap = (schema: unknown): ZodLike | null => {
  let current = schema as ZodLike | undefined;
  for (let depth = 0; depth < 10 && current; depth += 1) {
    const def = defOf(current);
    if (!def) return null;
    if (["optional", "nullable", "default", "readonly", "catch", "prefault", "nonoptional"].includes(def.type) && def.innerType) current = def.innerType;
    else if (def.type === "pipe" && def.in) current = def.in;
    else return current;
  }
  return null;
};

/** The schema of a child: an object's field, or a list's item. */
export const childSchema = (schema: unknown, key: string | number): ZodLike | null => {
  const inner = unwrap(schema);
  const def = defOf(inner);
  if (!def) return null;
  if (def.type === "object" && typeof key === "string") return def.shape?.[key] ?? null;
  if (def.type === "array") return def.element ?? null;
  return null;
};

/** Keys whose strings are files or codes, never words. */
const CODE_KEYS = new Set(["src", "icon", "tool", "id", "slug", "variant", "type", "lang"]);
/** Keys that hold longer text. */
const LONG_KEYS = new Set(["subtitle", "text", "intro", "answer", "description", "summary", "note", "promise", "paragraphs", "body", "quote"]);

/** Limits from the schema: a list's item count, a text's length. */
export const limitsOf = (schema: unknown): { min?: number; max?: number } => {
  const def = defOf(unwrap(schema));
  const limits: { min?: number; max?: number } = {};
  for (const check of def?.checks ?? []) {
    const { check: kind, minimum, maximum } = check._zod.def;
    if (kind === "min_length" && minimum !== undefined) limits.min = minimum;
    if (kind === "max_length" && maximum !== undefined) limits.max = maximum;
  }
  return limits;
};

/** What kind of field a value gets, from its schema (or, without one, its value). */
export const kindOf = (schema: unknown, key: string, value: unknown): FieldKind => {
  if (CODE_KEYS.has(key)) return "hidden";
  const inner = unwrap(schema);
  const def = defOf(inner);
  const type = def?.type ?? (Array.isArray(value) ? "array" : typeof value === "object" && value !== null ? "object" : typeof value);
  if (type === "enum" || type === "literal" || type === "undefined" || type === "never") return "hidden";
  if (type === "boolean") return "boolean";
  if (type === "number") return "number";
  if (type === "object") return "group";
  if (type === "array") {
    const element = def?.element ? defOf(unwrap(def.element))?.type : Array.isArray(value) ? typeof value[0] : undefined;
    if (element === "object") return "groups";
    if (element === "string") return "list";
    return "hidden";
  }
  if (type === "string") {
    if (def?.format === "date") return "date";
    if (key === "href" || key.endsWith("Href")) return "link";
    const text = typeof value === "string" ? value : "";
    const { max } = limitsOf(inner);
    return LONG_KEYS.has(key) || text.length > 70 || (max !== undefined && max > 160) ? "longtext" : "text";
  }
  return "hidden";
};

/** A blank item for a list, shaped like `like` (strings emptied; codes, numbers and switches kept). */
export const blankLike = (like: unknown, schema?: unknown): unknown => {
  if (typeof like === "string") return "";
  if (Array.isArray(like)) return like.length > 0 ? [blankLike(like[0], childSchema(schema, 0))] : [];
  if (like && typeof like === "object") {
    return Object.fromEntries(
      Object.entries(like).map(([key, value]) => [key, kindOf(childSchema(schema, key), key, value) === "hidden" ? value : blankLike(value, childSchema(schema, key))]),
    );
  }
  return like;
};

/**
 * Words that differ between what's live and the draft, as "live text → new
 * text" (trimmed). Templates with `{placeholders}` and lists that changed
 * length are left out: the preview can't place them until they're published.
 */
export const changedWords = (live: unknown, draft: unknown, into = new Map<string, string>()): Map<string, string> => {
  if (typeof live === "string" && typeof draft === "string") {
    const from = live.trim();
    if (from && from !== draft.trim() && !from.includes("{")) into.set(from, draft.trim());
    return into;
  }
  if (Array.isArray(live) && Array.isArray(draft)) {
    live.forEach((item, index) => changedWords(item, draft[index], into));
    return into;
  }
  if (live && draft && typeof live === "object" && typeof draft === "object") {
    for (const [key, value] of Object.entries(live)) changedWords(value, (draft as Record<string, unknown>)[key], into);
  }
  return into;
};

/** "primaryCta" → "Primary cta" (the fallback label for a key without a friendly name). */
export const humanize = (key: string): string => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** A zod issue's path as the form names fields: "sections.hero.title", "meta.description". */
export const pathKey = (path: readonly PropertyKey[]): string => path.map(String).join(".");

/** The validation problems of one value, by path. */
export const problemsOf = (schema: z.ZodType, value: unknown, prefix: readonly PropertyKey[]): Map<string, z.core.$ZodIssue> => {
  const result = schema.safeParse(value);
  const problems = new Map<string, z.core.$ZodIssue>();
  if (!result.success) for (const issue of result.error.issues) problems.set(pathKey([...prefix, ...issue.path]), issue);
  return problems;
};
