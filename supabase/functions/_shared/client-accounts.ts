import type { BirthJson } from "../../../src/types/api.ts";
import { bookingLocale } from "./emails/booking-emails.ts";
import { AuthAdminError, DbError, type AuthAdmin, type Db } from "./supabase.ts";

const q = encodeURIComponent;

/** What the team typed about a client (Add client, a booking or plan for them, a correction). */
export type ClientDetails = {
  email: string;
  name: string;
  phone?: string;
  locale?: string;
  gender?: "male" | "female" | null;
  birth?: BirthJson | null;
};

/** A client's profile, as far as the team's changes need it. */
export type ClientProfile = {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  gender: string | null;
  birth_details: unknown;
  added_at: string | null;
  created_at: string;
};

const PROFILE = "id,email,full_name,phone,gender,birth_details,added_at,created_at";

/** A row of the retired `clients` table, still waiting for its account (`moveSaved`). */
type SavedClientRow = {
  email: string;
  name: string;
  phone: string;
  locale: string;
  gender: "male" | "female" | null;
  birth_details: BirthJson | null;
  added_by: string | null;
  added_by_name: string | null;
  created_at: string;
};

/**
 * Clients live in their profile only (docs/supabase/SKILL.md → Profiles and
 * the team's clients). A client the team adds, books for or gives a plan to
 * gets a sign-in account made here (Supabase Auth's admin API: no email, no
 * password), so their profile can hold what the team knows; they sign in
 * later with Google or a code and find it all there.
 */
export const createClientAccounts = (db: Db, auth: AuthAdmin, adminName: (adminId: string) => Promise<string | null>, now: () => number) => {
  const profileOf = async (email: string): Promise<ClientProfile | null> =>
    (await db.select<ClientProfile>(`profiles?select=${PROFILE}&email=eq.${q(email.trim().toLowerCase())}`))[0] ?? null;

  /** Whether the client ever signed in to the account (one the team made and nobody used yet says no). */
  const signedIn = async (id: string): Promise<boolean> => (await auth.getUser(id)).last_sign_in_at !== null;

  /**
   * The account under the client's email: their own if they have one, else
   * one made now. Its profile gets the team's details in the fields still
   * empty (never over what's there). `mark`: "always" notes who added them
   * (Add client; once), "made" only when the account was made now (booking for
   * them, giving a plan). A made account is noted added as it was made, so
   * Insights doesn't count it as a sign-up.
   */
  const ensure = async (
    client: ClientDetails,
    adminId: string | null,
    options: { mark: "always" | "made"; byName?: string | null; at?: string },
  ): Promise<{ id: string; made: boolean }> => {
    const email = client.email.trim().toLowerCase();
    const name = client.name.trim().slice(0, 80);
    let profile = await profileOf(email);
    let made = false;
    if (!profile) {
      try {
        await auth.createUser({ email, name, locale: bookingLocale(client.locale) });
        made = true;
      } catch (error) {
        // Made by someone else a moment ago: theirs is used.
        if (!(error instanceof AuthAdminError && error.code === "email_exists")) throw error;
      }
      profile = await profileOf(email);
      if (!profile) throw new Error(`no profile for the account of ${email}`);
    }
    const patch: Record<string, unknown> = {};
    if (!profile.full_name.trim() && name) patch.full_name = name;
    if (!profile.phone.trim() && client.phone?.trim()) patch.phone = client.phone.trim().slice(0, 20);
    if (!profile.gender && client.gender) patch.gender = client.gender;
    if (!profile.birth_details && client.birth) patch.birth_details = client.birth;
    if (profile.added_at === null && (options.mark === "always" || made)) {
      patch.added_by = adminId;
      patch.added_by_name = options.byName !== undefined ? options.byName : adminId ? await adminName(adminId) : null;
      patch.added_at = options.at ?? (made ? profile.created_at : new Date(now()).toISOString());
    }
    if (Object.keys(patch).length > 0) await db.update(`profiles?id=eq.${q(profile.id)}`, patch);
    return { id: profile.id, made };
  };

  /**
   * The client's account once their email changes from `account`'s: the new
   * email's own account if it has one (an unused old one then goes), else the
   * old one moved to the new email if nobody ever signed in to it. A client's
   * own sign-in email is never changed: then only the new email's account, or
   * none.
   */
  const moveTo = async (account: ClientProfile | null, to: string): Promise<ClientProfile | null> => {
    const taken = await profileOf(to);
    if (!account || (await signedIn(account.id))) return taken;
    if (taken) {
      await auth.deleteUser(account.id);
      return taken;
    }
    await auth.updateEmail(account.id, to);
    return { ...account, email: to };
  };

  /** An owner's correction: the client's one record says it from now on (they see it on their account page too). */
  const correct = async (id: string, details: { name: string; phone: string; locale: string }) => {
    await db.update(`profiles?id=eq.${q(id)}`, { full_name: details.name.trim().slice(0, 80), phone: details.phone.trim().slice(0, 20), locale: bookingLocale(details.locale) });
  };

  /**
   * Clients saved on the retired `clients` table before profiles held them
   * (20261224090000_clients_in_profiles.sql moved those with an account):
   * each gets its account and leaves the table, a few per sweep. Returns how
   * many moved; once the table is gone, nothing.
   */
  const moveSaved = async (limit = 20): Promise<number> => {
    let rows: SavedClientRow[];
    try {
      rows = await db.select<SavedClientRow>(`clients?select=*&order=created_at&limit=${limit}`);
    } catch (error) {
      if (error instanceof DbError && error.status === 404) return 0;
      throw error;
    }
    let moved = 0;
    for (const row of rows) {
      try {
        await ensure(
          { email: row.email, name: row.name, phone: row.phone, locale: row.locale, gender: row.gender, birth: row.birth_details },
          row.added_by,
          { mark: "always", byName: row.added_by_name, at: row.created_at },
        );
        await db.remove(`clients?email=eq.${q(row.email)}`);
        moved += 1;
      } catch (error) {
        console.error(`saved client ${row.email} not moved to an account`, error);
      }
    }
    return moved;
  };

  return { profileOf, signedIn, ensure, moveTo, correct, moveSaved };
};

export type ClientAccounts = ReturnType<typeof createClientAccounts>;
