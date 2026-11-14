import type { BadgeColor, BadgeKind, BadgeOverrides, BadgeSetting } from "@/lib/clients/badges";
import { createTag } from "@/lib/dashboard/client-types-data";
import { getSupabase } from "@/lib/supabase/client";
import type { ClientTag, Json, Locale, PlanWords } from "@/types";

/**
 * The loyalty badge settings in the dashboard (docs/dashboard/SKILL.md →
 * Client types), straight to Supabase: anyone signed in reads them, only
 * owners change them. Tag badges (show a tag as a client badge) are on
 * `client_tags`.
 */

/** Every automatic badge's settings, in a fixed order. */
export const loadBadgeSettings = async (): Promise<BadgeSetting[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("badge_settings").select("kind, enabled, name, color, threshold");
  if (error) throw error;
  const order: BadgeKind[] = ["regular", "loyal", "premium", "longterm"];
  return (data ?? [])
    .map((row) => ({ kind: row.kind, enabled: row.enabled, name: (row.name ?? { en: "" }) as PlanWords, color: row.color, threshold: row.threshold }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
};

/** Saves one badge's settings (owners). */
export const saveBadgeSetting = async (kind: BadgeKind, fields: { enabled: boolean; name: PlanWords; color: BadgeColor; threshold: number | null }): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("badge_settings").update({ enabled: fields.enabled, name: fields.name as unknown as Json, color: fields.color, threshold: fields.threshold }).eq("kind", kind);
  if (error) throw error;
};

/** A tag's badge fields (whether it shows, its colour and display name), for the Tags manager. */
export const saveTagBadge = async (id: string, fields: { shown: boolean; color: BadgeColor; label: PlanWords | null }): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("client_tags").update({ shown: fields.shown, color: fields.color, label: (fields.label as unknown as Json) ?? null }).eq("id", id);
  if (error) throw error;
};

/** Updates one language's text inside a `PlanWords` object, keeping English required. */
export const updateBadgeWords = (current: PlanWords | null | undefined, baseName: string, language: Locale, value: string): PlanWords => {
  const base: PlanWords = current ? { ...current } : { en: baseName };
  if (language === "en") return { ...base, en: value.slice(0, 40) };
  const next = { ...base };
  if (value.trim()) next[language] = value.slice(0, 40);
  else delete next[language];
  return next;
};

/** Error thrown when trying to create a custom badge whose tag is already shown as a badge. */
export class DuplicateBadgeError extends Error {
  constructor() {
    super("duplicate_badge");
  }
}

/**
 * Creates a new custom badge, or promotes an existing hidden/private tag of the
 * same name (ignoring case) so hiding and re-adding a badge never collides.
 */
export const createOrShowBadge = async (
  existingTags: readonly ClientTag[],
  input: { name: string; color: BadgeColor; language?: Locale },
): Promise<{ tag: ClientTag; promoted: boolean }> => {
  const trimmed = input.name.trim().slice(0, 40);
  const lang = input.language ?? "en";
  const match = existingTags.find((tag) => tag.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (match?.shown) throw new DuplicateBadgeError();

  if (match) {
    const label = updateBadgeWords(match.label, match.name, lang, trimmed);
    await saveTagBadge(match.id, { shown: true, color: input.color, label });
    return { tag: { ...match, shown: true, color: input.color, label }, promoted: true };
  }

  const created = await createTag(trimmed);
  const label: PlanWords = lang === "en" ? { en: trimmed } : { en: trimmed, [lang]: trimmed };
  await saveTagBadge(created.id, { shown: true, color: input.color, label });
  return { tag: { ...created, shown: true, color: input.color, label }, promoted: false };
};

/** One client's manual overrides for the four built-in loyalty badges (`regular`, `loyal`, `premium`, `longterm`). */
export const loadClientBadgeOverrides = async (email: string): Promise<BadgeOverrides> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("client_badge_overrides").select("kind, granted").eq("email", email.trim().toLowerCase());
  if (error) throw error;
  const overrides: BadgeOverrides = {};
  for (const row of data ?? []) overrides[row.kind] = row.granted;
  return overrides;
};

/** All emails manually granted each built-in badge (`granted = true`), grouped by kind. */
export const loadGrantedBadgesByKind = async (): Promise<Record<BadgeKind, Set<string>>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("client_badge_overrides").select("email, kind, granted").eq("granted", true);
  if (error) throw error;
  const map: Record<BadgeKind, Set<string>> = { regular: new Set(), loyal: new Set(), premium: new Set(), longterm: new Set() };
  for (const row of data ?? []) map[row.kind].add(row.email.toLowerCase());
  return map;
};

/** Grants (`true`), revokes (`false`), or resets to the automatic rule (`null`) for one built-in badge (owners). */
export const setClientBadge = async (email: string, kind: BadgeKind, granted: boolean | null): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_client_badge", { p_email: email, p_kind: kind, p_granted: granted });
  if (error) throw error;
};
