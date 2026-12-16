import { getSupabase } from "@/lib/supabase/client";
import type { InsightsRange } from "@/lib/insights/periods";
import type { InsightsData, InsightsTab, PaymentOutcome, PaymentProblemsPage, WebsiteRefVisit } from "@/types";

/**
 * Insights' reads (docs/dashboard/SKILL.md → Insights): one database call per
 * tab, which adds everything up and returns a few kilobytes, never the rows.
 * The functions check who's asking: the team gets no money, and Money refuses
 * them.
 */
export const loadInsights = async <T extends InsightsTab>(tab: T, range: InsightsRange): Promise<InsightsData[T]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc(`insights_${tab}`, {
    p_from: range.from,
    p_to: range.to,
    p_prev_from: range.prevFrom,
    p_prev_to: range.prevTo,
    p_unit: range.unit,
  });
  if (error) throw error;
  return data as unknown as InsightsData[T];
};

/** One page of who had trouble paying in a period, newest first, each with every try. */
export const loadPaymentProblems = async (range: InsightsRange, outcome: PaymentOutcome | "all", limit: number, offset: number): Promise<PaymentProblemsPage> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_payment_problems", { p_from: range.from, p_to: range.to, p_outcome: outcome, p_limit: limit, p_offset: offset });
  if (error) throw error;
  return data as unknown as PaymentProblemsPage;
};

/** A WhatsApp chat opened from Payment problems, noted with who opened it; returns when. */
export const noteWhatsAppReminder = async (target: { bookingId: string | null; orderId: string | null }): Promise<string> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("note_payment_whatsapp", { p_booking: target.bookingId, p_order: target.orderId });
  if (error) throw error;
  return data as unknown as string;
};

/** The website visit behind a WhatsApp ref (New booking), or null when none had it in the last 90 days. */
export const lookUpWebsiteRef = async (ref: string): Promise<WebsiteRefVisit | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("website_ref", { p_ref: ref });
  if (error) throw error;
  return (data as unknown as WebsiteRefVisit | null) ?? null;
};
