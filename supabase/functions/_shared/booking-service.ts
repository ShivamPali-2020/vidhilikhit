import { bookingConfig } from "../../../src/config/booking.config.ts";
import { servicesConfig } from "../../../src/config/services.config.ts";
import { cancellationTerms, confirmDeadline, type CancellationTerms } from "../../../src/lib/booking-rules/refunds.ts";
import { bookingWindow, isOpenSlot, openSlots, type BusyInterval } from "../../../src/lib/booking-rules/slots.ts";
import type {
  AvailabilityDay,
  BookingDetailsInput,
  CreateOrderRequest,
  CreateOrderResponse,
  PublicBooking,
  SweepResponse,
} from "../../../src/types/api.ts";
import type { BookingStatus, PaymentStatus } from "../../../src/types/database.ts";
import type { ServiceConfig } from "../../../src/types/service.ts";
import {
  bookingCancelledEmail,
  bookingConfirmedEmail,
  bookingDeclinedEmail,
  bookingLocale,
  bookingReceivedEmail,
  ownerCancelledEmail,
  ownerNewBookingEmail,
  serviceName,
  type BookingLocale,
} from "./emails/booking-emails.ts";
import type { RenderedEmail } from "./emails/welcome-email.ts";
import type { BackendEnv } from "./env.ts";
import { createGoogle } from "./google.ts";
import type { Fetch } from "./http.ts";
import { createRazorpay, RazorpayError } from "./razorpay.ts";
import { createDb, DbError, OVERLAP } from "./supabase.ts";

const MINUTE = 60_000;

/** A `bookings` row as the backend reads it. */
export type BookingRow = {
  id: string;
  reference: string;
  user_id: string | null;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  status: BookingStatus;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  locale: string;
  details: Record<string, unknown>;
  amount_paise: number;
  meet_url: string | null;
  hold_expires_at: string | null;
  confirm_by: string | null;
  calendar_event_id: string | null;
};

/** A `payments` row. */
export type PaymentRow = {
  id: string;
  booking_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount_paise: number;
  refunded_paise: number;
  status: PaymentStatus;
};

/** A refund as Razorpay reports it (webhook or API). */
export type RazorpayRefund = { id: string; payment_id: string; amount: number; status: string };

/** Something the caller got wrong or can't do now; routes turn it into an error response. */
export class BookingProblem extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 502 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BookingProblem";
  }
}

const iso = (instant: number) => new Date(instant).toISOString();
const q = encodeURIComponent;

/** Whether the details match what the consultation asks for. */
const detailsComplete = (asks: ServiceConfig["asks"], details: BookingDetailsInput): boolean => {
  switch (asks) {
    case "birth":
      return Boolean(details.birth);
    case "couple":
      return Boolean(details.birth && details.partner);
    case "property":
      return Boolean(details.address?.trim());
    case "question":
      return Boolean(details.question?.trim());
  }
};

/**
 * Everything a booking goes through, shared by the routes: open times, holding
 * a time while the client pays, the payment being authorised (held), the
 * owner confirming (charged, Google Calendar event with Meet) or declining,
 * the client cancelling (refund under the policy), refunds settling, and the
 * scheduled sweep. Bookings change status only through `move_booking()`, so
 * every change is recorded and two changes can't cross.
 */
export const createBookingService = (env: BackendEnv, fetcher: Fetch, now: () => number = Date.now) => {
  const db = createDb(env, fetcher);
  const razorpay = createRazorpay(env, fetcher);
  const google = createGoogle(env, fetcher, db);
  const rules = bookingConfig;

  const serviceOf = (slug: string): ServiceConfig | undefined => servicesConfig.find((service) => service.slug === slug);

  const bookingById = async (id: string) => (await db.select<BookingRow>(`bookings?select=*&id=eq.${q(id)}`))[0] ?? null;
  const paymentOf = async (bookingId: string) => (await db.select<PaymentRow>(`payments?select=*&booking_id=eq.${q(bookingId)}`))[0] ?? null;

  const move = async (
    booking: { id: string },
    from: BookingStatus[],
    to: BookingStatus,
    kind: string,
    options: { note?: string; patch?: Record<string, string | null> } = {},
  ): Promise<BookingRow | null> => {
    const moved = await db.rpc<BookingRow[]>("move_booking", {
      p_id: booking.id,
      p_from: from,
      p_to: to,
      p_kind: kind,
      p_note: options.note ?? null,
      p_patch: options.patch ?? {},
    });
    return moved[0] ?? null;
  };

  /** Sends one email through Resend; never throws (a failed email mustn't undo a booking). */
  const send = async (to: string, email: RenderedEmail, key: string) => {
    if (!env.resendApiKey || !to) return;
    try {
      const response = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ from: env.emailFrom, to: [to], subject: email.subject, html: email.html, text: email.text }),
      });
      if (!response.ok) console.error(`email ${key} failed: ${response.status} ${await response.text()}`);
    } catch (error) {
      console.error(`email ${key} failed`, error);
    }
  };

  /** The owners' addresses, each with the language of their profile. */
  const owners = async (): Promise<{ email: string; locale: BookingLocale }[]> => {
    const rows = await db.select<{ email: string }>("admin_emails?select=email&is_owner=eq.true");
    if (rows.length === 0) return [];
    const list = rows.map((row) => `"${row.email}"`).join(",");
    const profiles = await db.select<{ email: string; locale: string }>(`profiles?select=email,locale&email=in.(${q(list)})`);
    return rows.map((row) => ({ email: row.email, locale: bookingLocale(profiles.find((profile) => profile.email === row.email)?.locale) }));
  };

  const emailOwners = async (make: (locale: BookingLocale) => RenderedEmail, key: string) => {
    try {
      for (const owner of await owners()) await send(owner.email, make(owner.locale), `${key}-${owner.email}`);
    } catch (error) {
      console.error(`owner email ${key} failed`, error);
    }
  };

  /** Times already taken (live bookings with their gap; a lapsed hold no longer counts). */
  const takenTimes = async (from: number, to: number): Promise<BusyInterval[]> => {
    const rows = await db.select<{ starts_at: string; busy_until: string; status: BookingStatus; hold_expires_at: string | null }>(
      `bookings?select=starts_at,busy_until,status,hold_expires_at&status=in.(held,awaiting_approval,confirmed)&busy_until=gt.${q(iso(from))}&starts_at=lt.${q(iso(to))}`,
    );
    const at = now();
    return rows
      .filter((row) => row.status !== "held" || !row.hold_expires_at || Date.parse(row.hold_expires_at) > at)
      .map((row) => ({ start: Date.parse(row.starts_at), end: Date.parse(row.busy_until) }));
  };

  /** Taken times plus Google Calendar busy times. If Google can't be reached, bookings still work (Siddhesh confirms each one). */
  const busyTimes = async (): Promise<BusyInterval[]> => {
    const { from, to } = bookingWindow(rules, now());
    const [taken, calendar] = await Promise.all([
      takenTimes(from, to),
      google.configured
        ? google.busy(from, to).catch((error: unknown) => {
            console.error("Google free/busy failed; offering times without it", error);
            return [];
          })
        : Promise.resolve([]),
    ]);
    return [...taken, ...calendar];
  };

  const toPublic = (booking: BookingRow, payment: PaymentRow | null): PublicBooking => ({
    id: booking.id,
    reference: booking.reference,
    serviceSlug: booking.service_slug,
    startsAt: booking.starts_at,
    endsAt: booking.ends_at,
    status: booking.status,
    amountPaise: booking.amount_paise,
    meetUrl: booking.status === "confirmed" ? booking.meet_url : null,
    holdExpiresAt: booking.status === "held" ? booking.hold_expires_at : null,
    confirmBy: booking.status === "awaiting_approval" ? booking.confirm_by : null,
    payment: payment ? { status: payment.status, refundedPaise: payment.refunded_paise } : null,
  });

  const publicById = async (id: string): Promise<PublicBooking> => {
    const booking = await bookingById(id);
    if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
    return toPublic(booking, await paymentOf(id));
  };

  /** Records a refund (new or updated); once processed, updates the payment's total and settles the booking. */
  const settleRefund = async (refund: RazorpayRefund, reason = "") => {
    const payment = (await db.select<PaymentRow>(`payments?select=*&razorpay_payment_id=eq.${q(refund.payment_id)}`))[0];
    if (!payment) return;
    const status = refund.status === "processed" ? "processed" : refund.status === "failed" ? "failed" : "pending";
    const existing = await db.update<{ id: string }>(`refunds?razorpay_refund_id=eq.${q(refund.id)}`, { status });
    if (existing.length === 0) {
      await db.insert("refunds", {
        payment_id: payment.id,
        razorpay_refund_id: refund.id,
        amount_paise: refund.amount,
        status,
        // A refund we didn't ask for is Razorpay releasing a held payment.
        reason: reason || (payment.status === "authorized" ? "released" : ""),
      });
    }
    if (status !== "processed") return;
    const processed = await db.select<{ amount_paise: number }>(`refunds?select=amount_paise&payment_id=eq.${payment.id}&status=eq.processed`);
    const total = Math.min(payment.amount_paise, processed.reduce((sum, row) => sum + row.amount_paise, 0));
    await db.update(`payments?id=eq.${payment.id}`, { refunded_paise: total, ...(total >= payment.amount_paise ? { status: "refunded" } : {}) });
    await move({ id: payment.booking_id }, ["refund_pending"], "refunded", "refund_processed", { note: refund.id });
  };

  /** Refunds part or all of a charged payment and records it. */
  const refund = async (booking: BookingRow, payment: PaymentRow, amountPaise: number, reason: string) => {
    if (!payment.razorpay_payment_id) throw new BookingProblem(409, "no_payment", "This booking has no charged payment.");
    const result = await razorpay.refund(payment.razorpay_payment_id, amountPaise, { booking_id: booking.id, reason });
    await settleRefund({ id: result.id, payment_id: payment.razorpay_payment_id, amount: result.amount, status: result.status }, reason);
  };

  const removeCalendarEvent = async (booking: BookingRow) => {
    if (!booking.calendar_event_id) return;
    await google.deleteEvent(booking.calendar_event_id).catch((error: unknown) => console.error("calendar event not removed", error));
  };

  const context = (booking: BookingRow) => ({ booking, siteUrl: env.siteUrl });

  return {
    /** Whether payments can be taken (secret key and Razorpay keys set). */
    ready: Boolean(env.supabaseUrl && env.supabaseSecretKey && env.razorpayKeyId && env.razorpayKeySecret),

    google,

    /** Open start times for a consultation, today and the next 30 days. */
    availability: async (slug: string): Promise<AvailabilityDay[]> => {
      const service = serviceOf(slug);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      return openSlots({ rules, durationMinutes: service.durationMinutes, now: now(), busy: await busyTimes() });
    },

    /** Holds the time and creates the Razorpay order the client pays against. */
    createOrder: async (input: CreateOrderRequest, userId: string | null): Promise<CreateOrderResponse> => {
      const service = serviceOf(input.service);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      if (!detailsComplete(service.asks, input.details)) throw new BookingProblem(400, "missing_details", "Some details are missing.");

      await db.rpc("expire_stale_holds");
      if (!isOpenSlot({ rules, durationMinutes: service.durationMinutes, now: now(), busy: await busyTimes() }, input.startsAt)) {
        throw new BookingProblem(409, "slot_taken", "That time is no longer available.");
      }

      const start = Date.parse(input.startsAt);
      const amountPaise = service.priceInr * 100;
      let booking: BookingRow;
      try {
        booking = await db.insert<BookingRow>("bookings", {
          user_id: userId,
          service_slug: service.slug,
          starts_at: iso(start),
          ends_at: iso(start + service.durationMinutes * MINUTE),
          gap_minutes: rules.gapMinutes,
          status: "held",
          hold_expires_at: iso(now() + rules.holdMinutes * MINUTE),
          contact_name: input.contact.name.trim(),
          contact_email: input.contact.email.trim().toLowerCase(),
          contact_phone: input.contact.phone,
          locale: input.locale,
          details: input.details,
          amount_paise: amountPaise,
        });
      } catch (error) {
        if (error instanceof DbError && error.code === OVERLAP) throw new BookingProblem(409, "slot_taken", "That time is no longer available.");
        throw error;
      }

      let orderId: string;
      try {
        const order = await razorpay.createOrder({
          amountPaise,
          receipt: booking.reference,
          notes: { booking_id: booking.id, reference: booking.reference, service: service.slug },
          holdForMinutes: rules.captureWindowMinutes,
        });
        orderId = order.id;
      } catch (error) {
        console.error("Razorpay order failed", error);
        await move(booking, ["held"], "expired", "order_failed", { note: error instanceof Error ? error.message.slice(0, 400) : undefined });
        throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
      }
      await db.insert("payments", { booking_id: booking.id, razorpay_order_id: orderId, amount_paise: amountPaise, status: "created" });

      return {
        ok: true,
        bookingId: booking.id,
        reference: booking.reference,
        orderId,
        amountPaise,
        currency: "INR",
        keyId: env.razorpayKeyId,
        holdExpiresAt: booking.hold_expires_at ?? iso(now()),
      };
    },

    /**
     * The client paid and Razorpay holds the money (from Checkout's handler or
     * the `payment.authorized` webhook, whichever comes first; the second
     * changes nothing). The booking waits for Siddhesh; both sides get an email.
     */
    recordAuthorization: async (orderId: string, paymentId: string, method: string | null): Promise<PublicBooking | null> => {
      const payment = (await db.select<PaymentRow>(`payments?select=*&razorpay_order_id=eq.${q(orderId)}`))[0];
      if (!payment) return null;
      await db.update(`payments?id=eq.${payment.id}&status=in.(created,failed)`, {
        status: "authorized",
        razorpay_payment_id: paymentId,
        method,
        authorized_at: iso(now()),
      });

      const booking = await bookingById(payment.booking_id);
      if (!booking) return null;
      if (booking.status === "held" || booking.status === "expired") {
        try {
          const moved = await move(booking, ["held", "expired"], "awaiting_approval", "payment_authorized", {
            note: paymentId,
            patch: { confirm_by: confirmDeadline(booking.starts_at, now(), rules) },
          });
          if (moved) {
            await send(moved.contact_email, bookingReceivedEmail(context(moved)), `received-${moved.id}`);
            await emailOwners((locale) => ownerNewBookingEmail({ ...context(moved), locale }), `owner-new-${moved.id}`);
            return toPublic(moved, await paymentOf(moved.id));
          }
        } catch (error) {
          // Paid after the hold ran out and someone else took the time: the
          // held money goes back by itself when Razorpay's window ends.
          if (!(error instanceof DbError && error.code === OVERLAP)) throw error;
          console.error(`late payment for ${booking.id}: time taken, payment will be released`);
        }
      }
      return publicById(booking.id);
    },

    /** Notes a failed payment attempt (the client can try again while the time is held). */
    recordFailure: async (orderId: string, paymentId: string) => {
      await db.update(`payments?razorpay_order_id=eq.${q(orderId)}&status=eq.created`, { status: "failed", razorpay_payment_id: paymentId });
    },

    /** Notes a capture Razorpay reports (normally the one `confirm` just made). */
    recordCapture: async (orderId: string, paymentId: string) => {
      await db.update(`payments?razorpay_order_id=eq.${q(orderId)}&status=in.(created,failed,authorized)`, {
        status: "captured",
        razorpay_payment_id: paymentId,
        captured_at: iso(now()),
      });
    },

    settleRefund,

    /** A booking as its status page shows it. */
    publicBooking: publicById,

    /** The booking's payment row (the verify route checks it belongs to the booking). */
    paymentOf,

    /**
     * The client cancels their own booking: a held payment is released, a
     * charged one refunded under the policy, and the calendar event removed.
     */
    cancel: async (bookingId: string, userId: string): Promise<{ booking: PublicBooking; terms: CancellationTerms }> => {
      const booking = await bookingById(bookingId);
      if (!booking || booking.user_id !== userId) throw new BookingProblem(404, "not_found", "No such booking.");
      const terms = cancellationTerms({ status: booking.status, startsAt: booking.starts_at, amountPaise: booking.amount_paise, now: now(), rules });
      if (!terms) throw new BookingProblem(409, "cannot_cancel", "This booking can't be cancelled now.");
      const payment = await paymentOf(booking.id);

      if (terms.kind === "release") {
        const moved = await move(booking, ["awaiting_approval"], "cancelled", "cancelled_by_client");
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
      } else {
        const moved = await move(booking, ["confirmed"], "refund_pending", "cancelled_by_client", { note: `refund ${terms.percent}%` });
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
        try {
          if (!payment) throw new Error("no payment");
          await refund(booking, payment, terms.amountPaise, "client_cancelled");
        } catch (error) {
          console.error("refund failed", error);
          await move(booking, ["refund_pending"], "confirmed", "refund_failed");
          throw new BookingProblem(502, "refund_failed", "The refund couldn't be started. Please try again.");
        }
        await removeCalendarEvent(booking);
      }

      await send(booking.contact_email, bookingCancelledEmail({ ...context(booking), terms }), `cancelled-${booking.id}`);
      await emailOwners((locale) => ownerCancelledEmail({ ...context(booking), locale, returnedPaise: terms.amountPaise }), `owner-cancelled-${booking.id}`);
      return { booking: await publicById(booking.id), terms };
    },

    /**
     * Siddhesh confirms: the held payment is charged, the session goes into
     * his Google Calendar with a Meet link (Google invites the client), and
     * the client gets the confirmation email.
     */
    confirm: async (bookingId: string): Promise<{ booking: PublicBooking; calendar: "added" | "not_connected" | "failed" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "awaiting_approval") throw new BookingProblem(409, "not_awaiting", "This booking isn't waiting for confirmation.");
      const payment = await paymentOf(booking.id);
      if (!payment?.razorpay_payment_id || payment.status !== "authorized") {
        throw new BookingProblem(409, "no_payment", "This booking has no held payment to charge.");
      }

      try {
        await razorpay.capture(payment.razorpay_payment_id, payment.amount_paise);
      } catch (error) {
        console.error("capture failed", error);
        const message = error instanceof RazorpayError ? error.message : "Razorpay couldn't charge the payment.";
        throw new BookingProblem(502, "capture_failed", message);
      }
      await db.update(`payments?id=eq.${payment.id}`, { status: "captured", captured_at: iso(now()) });

      const locale = bookingLocale(booking.locale);
      let calendar: "added" | "not_connected" | "failed" = "not_connected";
      let patch: Record<string, string | null> = {};
      if (google.configured && (await google.status()).connected) {
        try {
          const event = await google.createMeetEvent({
            requestId: booking.id,
            summary: `${serviceName(booking.service_slug, locale)} · ${booking.contact_name}`,
            description: [`Vidhilikhit · ${booking.reference}`, booking.contact_phone].filter(Boolean).join("\n"),
            start: booking.starts_at,
            end: booking.ends_at,
            attendee: booking.contact_email,
          });
          patch = { meet_url: event.meetUrl, calendar_event_id: event.eventId };
          calendar = "added";
        } catch (error) {
          console.error("calendar event failed", error);
          calendar = "failed";
        }
      }

      const moved = await move(booking, ["awaiting_approval"], "confirmed", "confirmed", { patch });
      if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
      await send(moved.contact_email, bookingConfirmedEmail(context(moved)), `confirmed-${moved.id}`);
      return { booking: toPublic(moved, await paymentOf(moved.id)), calendar };
    },

    /**
     * Siddhesh declines: before confirming, the hold is released; a confirmed
     * session is refunded in full and its calendar event removed.
     */
    decline: async (bookingId: string, note: string): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const trimmed = note.trim().slice(0, 400);

      if (booking.status === "awaiting_approval") {
        const moved = await move(booking, ["awaiting_approval"], "declined", "declined", { note: trimmed || undefined });
        if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
        await send(booking.contact_email, bookingDeclinedEmail({ ...context(booking), note: trimmed }), `declined-${booking.id}`);
      } else if (booking.status === "confirmed") {
        const payment = await paymentOf(booking.id);
        const moved = await move(booking, ["confirmed"], "refund_pending", "declined", { note: trimmed || undefined });
        if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
        try {
          if (!payment) throw new Error("no payment");
          await refund(booking, payment, payment.amount_paise - payment.refunded_paise, "declined");
        } catch (error) {
          console.error("refund failed", error);
          await move(booking, ["refund_pending"], "confirmed", "refund_failed");
          throw new BookingProblem(502, "refund_failed", "The refund couldn't be started. Please try again.");
        }
        await removeCalendarEvent(booking);
        await send(
          booking.contact_email,
          bookingDeclinedEmail({ ...context(booking), note: trimmed, refundPaise: payment ? payment.amount_paise - payment.refunded_paise : 0 }),
          `declined-${booking.id}`,
        );
      } else {
        throw new BookingProblem(409, "not_awaiting", "This booking can't be declined now.");
      }
      return publicById(booking.id);
    },

    /**
     * The scheduled sweep: frees lapsed holds, declines bookings not confirmed
     * in time (their payments are released) and completes finished sessions.
     */
    sweep: async (): Promise<SweepResponse> => {
      const expired = await db.rpc<number>("expire_stale_holds");
      const due = await db.select<BookingRow>(`bookings?select=*&status=eq.awaiting_approval&confirm_by=lt.${q(iso(now()))}`);
      let declined = 0;
      for (const booking of due) {
        const moved = await move(booking, ["awaiting_approval"], "declined", "auto_declined");
        if (!moved) continue;
        declined += 1;
        await send(booking.contact_email, bookingDeclinedEmail({ ...context(booking), late: true }), `declined-${booking.id}`);
      }
      const completed = await db.rpc<number>("complete_past_bookings");
      return { ok: true, expired, declined, completed };
    },
  };
};

export type BookingService = ReturnType<typeof createBookingService>;
