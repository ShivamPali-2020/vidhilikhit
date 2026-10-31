/**
 * Edits from the dashboard are stored as patches over the repo's seed files:
 * a JSON object holding only what changed. Objects merge key by key; a list
 * or a value replaces the seed's whole. Keeping patches small means later
 * changes to the seed files still show wherever nobody has edited.
 *
 * Pure and self-contained (no imports), so the website, the build and the
 * backend share it.
 */

/** A JSON object (not a list or null). */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The seed with a patch laid over it. `undefined` and `null` in the patch leave the seed's value. */
export const mergePatch = <T>(base: T, patch: unknown): T => {
  if (patch === undefined || patch === null) return base;
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch as T;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) merged[key] = key in base ? mergePatch(base[key], value) : value;
  return merged as T;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The smallest patch that turns `base` into `edited`, or `undefined` when they
 * are the same. Objects are compared key by key; lists and values whole.
 */
export const diffPatch = (base: unknown, edited: unknown): unknown => {
  if (same(base, edited)) return undefined;
  if (!isPlainObject(base) || !isPlainObject(edited)) return edited;
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(edited)) {
    const change = key in base ? diffPatch(base[key], value) : value;
    if (change !== undefined) patch[key] = change;
  }
  return Object.keys(patch).length > 0 ? patch : undefined;
};
