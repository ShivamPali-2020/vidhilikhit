import { getSupabase } from "@/lib/supabase/client";
import type { PaymentEntry } from "@/types";

/**
 * The Payments page's read: every Razorpay payment with its booking and
 * refunds, newest first (admins see all under row-level security). Throws on
 * an error.
 */
export const loadPayments = async (): Promise<PaymentEntry[]> => {
  const supabase = await getSupabase();
  const { data: payments, error } = await supabase
    .from("payments")
    .select("id, booking_id, amount_paise, refunded_paise, status, method, razorpay_payment_id, created_at, captured_at")
    // Only money a client really paid: attempts that failed or were never finished stay out.
    .in("status", ["authorized", "captured", "refunded"])
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;
  const rows = payments ?? [];
  if (rows.length === 0) return [];
  const [bookings, refunds] = await Promise.all([
    supabase.from("bookings").select("id, reference, contact_name, contact_email, service_slug, starts_at").in("id", rows.map((row) => row.booking_id)),
    supabase.from("refunds").select("id, payment_id, amount_paise, status, reason, created_at").in("payment_id", rows.map((row) => row.id)).order("created_at"),
  ]);
  for (const result of [bookings, refunds]) if (result.error) throw result.error;
  const byId = new Map((bookings.data ?? []).map((booking) => [booking.id, booking]));
  return rows.flatMap((row): PaymentEntry[] => {
    const booking = byId.get(row.booking_id);
    if (!booking) return [];
    return [
      {
        id: row.id,
        bookingId: row.booking_id,
        reference: booking.reference,
        clientName: booking.contact_name,
        clientEmail: booking.contact_email,
        serviceSlug: booking.service_slug,
        startsAt: booking.starts_at,
        amountPaise: row.amount_paise,
        refundedPaise: row.refunded_paise,
        status: row.status,
        method: row.method,
        razorpayPaymentId: row.razorpay_payment_id,
        createdAt: row.created_at,
        capturedAt: row.captured_at,
        refunds: (refunds.data ?? [])
          .filter((refund) => refund.payment_id === row.id)
          .map((refund) => ({ id: refund.id, amountPaise: refund.amount_paise, status: refund.status, reason: refund.reason, createdAt: refund.created_at })),
      },
    ];
  });
};
