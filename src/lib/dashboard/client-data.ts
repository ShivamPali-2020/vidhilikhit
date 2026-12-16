import { birthFromJson } from "@/lib/account/birth-json";
import { getSupabase } from "@/lib/supabase/client";
import type { BirthDetails, ClientRecord, ClientVisit, DashboardBooking, DashboardReview, Json } from "@/types";
import { loadBookings } from "./dashboard-data";
import { loadReviewsByEmail } from "./reviews-data";

type RecordRow = {
  email: string;
  name: string;
  phone: string;
  locale: string;
  gender: string | null;
  birth_details: Json | null;
  added_by_name: string | null;
  created_at: string;
};

const recordFrom = (row: RecordRow): ClientRecord => ({
  email: row.email,
  name: row.name,
  phone: row.phone,
  locale: row.locale,
  gender: row.gender === "male" || row.gender === "female" ? row.gender : null,
  birth: birthFromJson(row.birth_details),
  addedByName: row.added_by_name,
  createdAt: row.created_at,
});

/** The client the team saved under this email (`clients`), or null. Throws on an error. */
export const loadClientRecord = async (email: string): Promise<ClientRecord | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("clients")
    .select("email, name, phone, locale, gender, birth_details, added_by_name, created_at")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return data ? recordFrom(data as RecordRow) : null;
};

/**
 * One client's page: their bookings, their profile when they have an
 * account, their reviews, what the team saved about them (`record`), and
 * their earliest plan (`plan`, for someone who only has one). Throws on an error.
 */
export const loadClient = async (
  email: string,
): Promise<{
  bookings: DashboardBooking[];
  profile: { name: string; phone: string; birth: BirthDetails | null } | null;
  reviews: DashboardReview[];
  record: ClientRecord | null;
  plan: { contactName: string; locale: string; createdAt: string } | null;
}> => {
  const supabase = await getSupabase();
  const [bookings, profile, reviews, record, plan] = await Promise.all([
    loadBookings({ email, limit: 500 }),
    supabase.from("profiles").select("full_name, phone, birth_details").eq("email", email.toLowerCase()).maybeSingle(),
    loadReviewsByEmail(email).catch(() => []),
    loadClientRecord(email),
    supabase.from("client_subscriptions").select("contact_name, locale, created_at").eq("email", email.toLowerCase()).order("created_at").limit(1).maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (plan.error) throw plan.error;
  return {
    bookings,
    profile: profile.data ? { name: profile.data.full_name, phone: profile.data.phone, birth: birthFromJson(profile.data.birth_details) } : null,
    reviews,
    record,
    plan: plan.data ? { contactName: plan.data.contact_name, locale: plan.data.locale, createdAt: plan.data.created_at } : null,
  };
};

/** The client's latest visits made while signed in (`client_visits()`: the 20 newest of the last 90 days). Throws on an error. */
export const loadClientVisits = async (email: string): Promise<ClientVisit[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("client_visits", { p_email: email });
  if (error) throw error;
  return Array.isArray(data) ? (data as unknown as ClientVisit[]) : [];
};
