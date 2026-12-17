import { getSupabase } from "@/lib/supabase/client";
import type { TeamMember, WeeklyLocale } from "@/types";

/**
 * The Team page's reads and writes, straight to Supabase. Row-level security
 * decides who may do what: an owner adds, renames and removes admins, picks
 * who gets booking emails and alerts (urgent pushes; the Monday email, owners
 * only, and its language) and who the owners are (`set_owner()`, never none);
 * an admin can change only their own booking emails and name. Every function
 * throws on an error.
 */

/** Everyone who can open the dashboard, owners first. */
export const loadTeam = async (): Promise<TeamMember[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("team");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    email: row.email,
    name: row.name,
    isOwner: row.is_owner,
    notify: row.notify,
    weeklyEmail: row.weekly_email,
    weeklyLocale: row.weekly_locale,
    urgentPush: row.urgent_push,
    addedAt: row.added_at,
    lastSignInAt: row.last_sign_in_at,
  }));
};

/** Lets an email into the dashboard (owner only). They sign in with it as usual. */
export const addMember = async (email: string, name: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("admin_emails").insert({ email: email.trim().toLowerCase(), name: name.trim() });
  if (error) throw error;
};

/** What the Team page changes about someone: their name, booking emails and alerts. */
export type MemberChange = { name?: string; notify?: boolean; weeklyEmail?: boolean; weeklyLocale?: WeeklyLocale; urgentPush?: boolean };

/** A change as `admin_emails` columns (only those given). */
export const memberColumns = (change: MemberChange) => ({
  ...(change.name === undefined ? {} : { name: change.name.trim() }),
  ...(change.notify === undefined ? {} : { notify: change.notify }),
  ...(change.weeklyEmail === undefined ? {} : { weekly_email: change.weeklyEmail }),
  ...(change.weeklyLocale === undefined ? {} : { weekly_locale: change.weeklyLocale }),
  ...(change.urgentPush === undefined ? {} : { urgent_push: change.urgentPush }),
});

/** Changes someone's name, booking emails or alerts. Resolves false when nothing changed (not allowed). */
export const updateMember = async (email: string, change: MemberChange): Promise<boolean> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("admin_emails")
    .update(memberColumns(change))
    .eq("email", email)
    .select("email");
  if (error) throw error;
  return (data ?? []).length > 0;
};

/** Takes someone's access away (owner only; owners can't be removed here). */
export const removeMember = async (email: string): Promise<boolean> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("admin_emails").delete().eq("email", email).select("email");
  if (error) throw error;
  return (data ?? []).length > 0;
};

/** Makes someone an owner (`true`) or an admin (owners only; the team always keeps at least one owner). */
export const setOwner = async (email: string, owner: boolean): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_owner", { p_email: email, p_owner: owner });
  if (error) throw error;
};
