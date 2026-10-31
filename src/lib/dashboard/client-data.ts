import { birthFromJson } from "@/lib/account/birth-json";
import { getSupabase } from "@/lib/supabase/client";
import type { BirthDetails, DashboardBooking, DashboardReview } from "@/types";
import { loadBookings } from "./dashboard-data";
import { loadReviewsByEmail } from "./reviews-data";

/** One client's page: their bookings, their profile when they have an account, and their reviews. Throws on an error. */
export const loadClient = async (
  email: string,
): Promise<{ bookings: DashboardBooking[]; profile: { name: string; phone: string; birth: BirthDetails | null } | null; reviews: DashboardReview[] }> => {
  const supabase = await getSupabase();
  const [bookings, profile, reviews] = await Promise.all([
    loadBookings({ email, limit: 500 }),
    supabase.from("profiles").select("full_name, phone, birth_details").eq("email", email.toLowerCase()).maybeSingle(),
    loadReviewsByEmail(email).catch(() => []),
  ]);
  if (profile.error) throw profile.error;
  return {
    bookings,
    profile: profile.data ? { name: profile.data.full_name, phone: profile.data.phone, birth: birthFromJson(profile.data.birth_details) } : null,
    reviews,
  };
};
