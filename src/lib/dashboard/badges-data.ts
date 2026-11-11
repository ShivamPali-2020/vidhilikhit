import type { BadgeColor, BadgeKind, BadgeSetting } from "@/lib/clients/badges";
import { getSupabase } from "@/lib/supabase/client";
import type { Json, PlanWords } from "@/types";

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
