import { bookingConfig, sessionEmails } from "../../../src/config/booking.config.ts";
import { settingsFromRow, withSettings, type AvailabilityRow } from "../../../src/lib/booking-rules/availability.ts";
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
import type { BookingRules } from "../../../src/types/booking.ts";
import type { BookingStatus, PaymentStatus } from "../../../src/types/database.ts";
import type { ServiceConfig } from "../../../src/types/service.ts";
import { createContent } from "./content.ts";
import {
  bookingCancelledEmail,
  bookingConfirmedEmail,
  bookingDeclinedEmail,
  bookingLocale,
  bookingMovedEmail,
  bookingReceivedEmail,
  meetLinkEmail,
  ownerCancelledEmail,
  ownerDetailsChangedEmail,
  reviewRequestEmail,
  sessionNotesEmail,
  sessionReminderEmail,
  ownerNewBookingEmail,
  serviceName,
  type BookingLocale,
} from "./emails/booking-emails.ts";
import { sendEmail } from "./emails/send.ts";
import type { RenderedEmail } from "./emails/welcome-email.ts";
import type { BackendEnv } from "./env.ts";
import { createGoogle } from "./google.ts";
import type { Fetch } from "./http.ts";
import { createRazorpay, RazorpayError } from "./razorpay.ts";
import { createDb, DbError, OVERLAP } from "./supabase.ts";

const MINUTE = 60_000;

/** The owner can move a session up to this many days ahead, even when clients can book fewer. */
const OWNER_DAYS_AHEAD = 60;

/** A `bookings` row as the backend reads it. */
export type BookingRow = {
  id: string;
  reference: string;
  user_id: string | null;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  /** `ends_at` plus the gap after the session. */
  busy_until: string;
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

/** Busy intervals with one stretch cut out (a booking's own calendar event, when moving it). */
const withoutStretch = (busy: BusyInterval[], start: number, end: number): BusyInterval[] =>
  busy.flatMap((interval) =>
    interval.end <= start || interval.start >= end
      ? [interval]
      : [
          ...(interval.start < start ? [{ start: interval.start, end: start }] : []),
          ...(interval.end > end ? [{ start: end, end: interval.end }] : []),
        ],
  );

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
 * Everything a booking goes through, shared by the routes: open times, the
 * client's request and payment being authorised (held), the owner confirming
 * (charged, Google Calendar event with Meet) — at the asked time or another —
 * declining or rescheduling, the client cancelling (refund under the policy),
 * refunds settling, and the scheduled sweep.
 *
 * Only confirmed sessions take a time: several clients may request the same
 * one, and the owner picks. Bookings change only through `move_booking()`, so
 * every change is recorded and two changes can't cross.
 */
export const createBookingService = (env: BackendEnv, fetcher: Fetch, now: () => number = Date.now) => {
  const db = createDb(env, fetcher);
  const razorpay = createRazorpay(env, fetcher);
  const google = createGoogle(env, fetcher, db);
  const content = createContent(db);

  /**
   * The booking rules now: `booking.config.ts` with the hours and session
   * rules saved in the dashboard laid over it. If they can't be read, the
   * file's values apply (the booking page keeps working).
   */
  const loadRules = async (): Promise<BookingRules> => {
    try {
      const [row] = await db.select<AvailabilityRow>("availability?select=hours,gap_minutes,step_minutes,min_notice_minutes,max_days_ahead");
      const settings = settingsFromRow(row);
      if (row && !settings) console.error("saved availability doesn't make sense; using booking.config.ts");
      return withSettings(bookingConfig, settings);
    } catch (error) {
      console.error("availability not readable; using booking.config.ts", error);
      return bookingConfig;
    }
  };

  /** The owner may move a booking to any open time, however soon, and further ahead than clients can book. */
  const ownerRulesOf = (rules: BookingRules): BookingRules => ({
    ...rules,
    minNoticeMinutes: 0,
    maxDaysAhead: Math.max(rules.maxDaysAhead, OWNER_DAYS_AHEAD),
  });

  /** A consultation that's on the site now (published price and length); hidden ones can't be booked. */
  const serviceOf = async (slug: string): Promise<ServiceConfig | undefined> =>
    (await content.services()).find((service) => service.slug === slug && !service.hidden);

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

  /** Sends one email (Brevo or Resend); never throws, as a failed email mustn't undo a booking. */
  const send = async (to: string, email: RenderedEmail, key: string) => {
    await sendEmail(env, fetcher, to, email, key);
  };

  /**
   * Who gets the team's booking emails (`admin_emails.notify`; by default the
   * owners), each with the language of their profile.
   */
  const owners = async (): Promise<{ email: string; locale: BookingLocale }[]> => {
    const team = await db.select<{ email: string; is_owner: boolean; notify?: boolean | null }>("admin_emails?select=email,is_owner,notify");
    const rows = team.filter((row) => row.notify ?? row.is_owner);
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

  /**
   * Emails each claimed booking (`claim` marks them in the database, so a
   * booking is emailed once); a sent one goes in the booking's history as
   * `kind`, a failed one is given back for the next sweep. Never throws: these
   * emails mustn't stop the sweep.
   */
  const emailClaimed = async (
    claim: () => Promise<BookingRow[]>,
    make: (booking: BookingRow, names: Awaited<ReturnType<typeof content.serviceNames>>) => Promise<RenderedEmail> | RenderedEmail,
    kind: "reminder_sent" | "review_asked",
    release: Record<string, null>,
  ): Promise<number> => {
    try {
      const due = await claim();
      if (due.length === 0) return 0;
      const names = await content.serviceNames();
      let sent = 0;
      for (const booking of due) {
        const ok = await sendEmail(env, fetcher, booking.contact_email, await make(booking, names), `${kind}-${booking.id}-${booking.starts_at}`);
        if (ok) {
          sent += 1;
          await db.insert("booking_events", { booking_id: booking.id, kind, from_status: booking.status, to_status: booking.status });
        } else {
          await db.update(`bookings?id=eq.${q(booking.id)}`, release);
        }
      }
      return sent;
    } catch (error) {
      console.error(`${kind} emails failed`, error);
      return 0;
    }
  };

  /** The day before a confirmed session: how to get ready, the Meet link, WhatsApp for another time. */
  const sendReminders = () => {
    let whatsapp: Promise<string> | undefined;
    return emailClaimed(
      () =>
        db.rpc<BookingRow[]>("claim_reminders", {
          p_before: `${sessionEmails.reminderHoursBefore} hours`,
          p_min_ahead: `${sessionEmails.reminderMinMinutesAhead} minutes`,
        }),
      async (booking, names) => sessionReminderEmail({ booking, siteUrl: env.siteUrl, names, whatsapp: await (whatsapp ??= content.whatsapp()) }),
      "reminder_sent",
      { reminded_for: null },
    );
  };

  /** A few hours after a completed session, in the daytime (India time): would they share a few words? */
  const askForReviews = async () => {
    const hour = new Date(now() + bookingConfig.utcOffsetMinutes * MINUTE).getUTCHours();
    const [from, to] = sessionEmails.reviewSendHours;
    if (hour < from || hour >= to) return 0;
    return emailClaimed(
      () =>
        db.rpc<BookingRow[]>("claim_review_requests", {
          p_after: `${sessionEmails.reviewHoursAfter} hours`,
          p_within: `${sessionEmails.reviewWithinDays} days`,
          p_quiet: `${sessionEmails.reviewQuietDays} days`,
        }),
      (booking, names) => reviewRequestEmail({ booking, siteUrl: env.siteUrl, names }),
      "review_asked",
      { review_asked_at: null },
    );
  };

  /** Times taken by confirmed sessions (with their gap). Requests don't block anyone. */
  const takenTimes = async (from: number, to: number, except?: string): Promise<BusyInterval[]> => {
    const rows = await db.select<{ id: string; starts_at: string; busy_until: string }>(
      `bookings?select=id,starts_at,busy_until&status=eq.confirmed&busy_until=gt.${q(iso(from))}&starts_at=lt.${q(iso(to))}`,
    );
    return rows.filter((row) => row.id !== except).map((row) => ({ start: Date.parse(row.starts_at), end: Date.parse(row.busy_until) }));
  };

  /** Time off saved in the dashboard (none when it can't be read). */
  const timeOff = async (from: number, to: number): Promise<BusyInterval[]> => {
    try {
      const rows = await db.select<{ starts_at: string; ends_at: string }>(
        `time_off?select=starts_at,ends_at&ends_at=gt.${q(iso(from))}&starts_at=lt.${q(iso(to))}`,
      );
      return rows.map((row) => ({ start: Date.parse(row.starts_at), end: Date.parse(row.ends_at) }));
    } catch (error) {
      console.error("time off not readable", error);
      return [];
    }
  };

  /**
   * Confirmed sessions, time off and Google Calendar busy times, across the
   * rules' booking window. When moving a booking, its own time and calendar
   * event don't count. If Google can't be reached, times are offered without
   * it (Siddhesh confirms each one).
   */
  const busyTimes = async (rules: BookingRules, moving?: BookingRow): Promise<BusyInterval[]> => {
    const { from, to } = bookingWindow(rules, now());
    const [taken, away, calendar] = await Promise.all([
      takenTimes(from, to, moving?.id),
      timeOff(from, to),
      google.configured
        ? google.busy(from, to).catch((error: unknown) => {
            console.error("Google free/busy failed; offering times without it", error);
            return [];
          })
        : Promise.resolve([]),
    ]);
    const own = moving?.calendar_event_id ? withoutStretch(calendar, Date.parse(moving.starts_at), Date.parse(moving.ends_at)) : calendar;
    return [...taken, ...away, ...own];
  };

  const durationOf = (booking: BookingRow) => Date.parse(booking.ends_at) - Date.parse(booking.starts_at);

  /** Open times the owner can move a booking to (no minimum notice). */
  const ownerTimesFor = async (booking: BookingRow): Promise<AvailabilityDay[]> => {
    const rules = ownerRulesOf(await loadRules());
    return openSlots({ rules, durationMinutes: durationOf(booking) / MINUTE, now: now(), busy: await busyTimes(rules, booking) });
  };

  /** The confirmed session (other than this booking) already in a stretch of time, gap included. */
  const confirmedIn = async (bookingId: string, start: number, busyUntil: number) =>
    (
      await db.select<{ id: string }>(
        `bookings?select=id&status=eq.confirmed&starts_at=lt.${q(iso(busyUntil))}&busy_until=gt.${q(iso(start))}`,
      )
    ).find((row) => row.id !== bookingId) ?? null;

  /** The gap kept after a booking's session. */
  const gapOf = (booking: BookingRow) => Date.parse(booking.busy_until) - Date.parse(booking.ends_at);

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

  /** What every email needs: the booking, the site's address and the consultations' live names. */
  const context = async (booking: BookingRow) => ({ booking, siteUrl: env.siteUrl, names: await content.serviceNames() });

  /** The session in the connected Google Calendar, with a Meet link (Google invites the client). */
  const meetEventFor = async (booking: BookingRow, start: number, end: number) =>
    google.createMeetEvent({
      requestId: booking.id,
      summary: `${serviceName(booking.service_slug, bookingLocale(booking.locale), await content.serviceNames())} · ${booking.contact_name}`,
      description: [`Vidhilikhit · ${booking.reference}`, booking.contact_phone].filter(Boolean).join("\n"),
      start: iso(start),
      end: iso(end),
      attendee: booking.contact_email,
    });

  return {
    /** Whether payments can be taken (secret key and Razorpay keys set). */
    ready: Boolean(env.supabaseUrl && env.supabaseSecretKey && env.razorpayKeyId && env.razorpayKeySecret),

    google,

    /** Open start times for a consultation, from today to the end of the booking window. */
    availability: async (slug: string): Promise<AvailabilityDay[]> => {
      const service = await serviceOf(slug);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const rules = await loadRules();
      return openSlots({ rules, durationMinutes: service.durationMinutes, now: now(), busy: await busyTimes(rules) });
    },

    /** Records the request and creates the Razorpay order the client pays against (the time stays open to others). */
    createOrder: async (input: CreateOrderRequest, userId: string | null): Promise<CreateOrderResponse> => {
      const service = await serviceOf(input.service);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      if (!detailsComplete(service.asks, input.details)) throw new BookingProblem(400, "missing_details", "Some details are missing.");

      await db.rpc("expire_stale_holds");
      const rules = await loadRules();
      if (!isOpenSlot({ rules, durationMinutes: service.durationMinutes, now: now(), busy: await busyTimes(rules) }, input.startsAt)) {
        throw new BookingProblem(409, "slot_taken", "That time is no longer available.");
      }

      const start = Date.parse(input.startsAt);
      const amountPaise = service.priceInr * 100;
      const booking = await db.insert<BookingRow>("bookings", {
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
     * changes nothing). The request waits for Siddhesh, even if he has since
     * confirmed someone else at that time (he can confirm it at another time);
     * both sides get an email.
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
        const moved = await move(booking, ["held", "expired"], "awaiting_approval", "payment_authorized", {
          note: paymentId,
          patch: { confirm_by: confirmDeadline(booking.starts_at, now(), bookingConfig) },
        });
        if (moved) {
          const taken = Boolean(await confirmedIn(moved.id, Date.parse(moved.starts_at), Date.parse(moved.busy_until)));
          const ctx = await context(moved);
          await send(moved.contact_email, bookingReceivedEmail(ctx), `received-${moved.id}`);
          await emailOwners((locale) => ownerNewBookingEmail({ ...ctx, locale, taken }), `owner-new-${moved.id}`);
          return toPublic(moved, await paymentOf(moved.id));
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
     * The client changes what they shared (birth details, partner, property,
     * question) or their WhatsApp number, until the session starts. The
     * consultation's form rules still apply; the team is emailed and the
     * booking's history notes it. Nothing changed: nothing happens.
     */
    updateDetails: async (bookingId: string, userId: string, input: { details: BookingDetailsInput; phone: string }): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking || booking.user_id !== userId) throw new BookingProblem(404, "not_found", "No such booking.");
      if ((booking.status !== "awaiting_approval" && booking.status !== "confirmed") || Date.parse(booking.starts_at) <= now()) {
        throw new BookingProblem(409, "cannot_edit", "These details can't be changed any more.");
      }
      const service = (await content.services()).find((item) => item.slug === booking.service_slug);
      if (service && !detailsComplete(service.asks, input.details)) throw new BookingProblem(400, "missing_details", "Some details are missing.");
      const details = JSON.parse(JSON.stringify(input.details)) as Record<string, unknown>;
      if (JSON.stringify(details) === JSON.stringify(booking.details) && input.phone === booking.contact_phone) return publicById(booking.id);

      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}&status=in.(awaiting_approval,confirmed)`, { details, contact_phone: input.phone });
      if (!updated) throw new BookingProblem(409, "cannot_edit", "This booking just changed. Please reload.");
      await db.insert("booking_events", { booking_id: booking.id, kind: "details_changed", from_status: updated.status, to_status: updated.status });
      const ctx = await context(updated);
      await emailOwners((locale) => ownerDetailsChangedEmail({ ...ctx, locale }), `details-${updated.id}-${now()}`);
      return toPublic(updated, await paymentOf(updated.id));
    },

    /**
     * The client cancels their own booking: a held payment is released, a
     * charged one refunded under the policy, and the calendar event removed.
     */
    cancel: async (bookingId: string, userId: string): Promise<{ booking: PublicBooking; terms: CancellationTerms }> => {
      const booking = await bookingById(bookingId);
      if (!booking || booking.user_id !== userId) throw new BookingProblem(404, "not_found", "No such booking.");
      const terms = cancellationTerms({ status: booking.status, startsAt: booking.starts_at, amountPaise: booking.amount_paise, now: now(), rules: bookingConfig });
      if (!terms) throw new BookingProblem(409, "cannot_cancel", "This booking can't be cancelled now.");
      const payment = await paymentOf(booking.id);

      if (terms.kind === "release") {
        const moved = await move(booking, ["awaiting_approval"], "cancelled", "cancelled_by_client");
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
      } else if (terms.amountPaise === 0) {
        // Less than 24 hours before: cancelled without a refund, under the policy.
        const moved = await move(booking, ["confirmed"], "cancelled", "cancelled_by_client", { note: "no refund (late)" });
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
        await removeCalendarEvent(booking);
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

      const ctx = await context(booking);
      await send(booking.contact_email, bookingCancelledEmail({ ...ctx, terms }), `cancelled-${booking.id}`);
      await emailOwners((locale) => ownerCancelledEmail({ ...ctx, locale, returnedPaise: terms.amountPaise }), `owner-cancelled-${booking.id}`);
      return { booking: await publicById(booking.id), terms };
    },

    /** Times a request or confirmed session can move to (for the owner). */
    ownerTimes: async (bookingId: string): Promise<AvailabilityDay[]> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "awaiting_approval" && booking.status !== "confirmed") {
        throw new BookingProblem(409, "not_movable", "This booking can't be moved now.");
      }
      return ownerTimesFor(booking);
    },

    /**
     * Siddhesh confirms a request, at the asked time or at `startsAt` (agreed
     * with the client): the held payment is charged, the session goes into
     * his Google Calendar with a Meet link (Google invites the client), and
     * the client gets the confirmation email. A time already confirmed for
     * someone else is refused before anything is charged.
     */
    confirm: async (
      bookingId: string,
      startsAt?: string,
    ): Promise<{ booking: PublicBooking; calendar: "added" | "not_connected" | "failed" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "awaiting_approval") throw new BookingProblem(409, "not_awaiting", "This booking isn't waiting for confirmation.");
      const payment = await paymentOf(booking.id);
      if (!payment?.razorpay_payment_id || payment.status !== "authorized") {
        throw new BookingProblem(409, "no_payment", "This booking has no held payment to charge.");
      }

      const moving = startsAt !== undefined && Date.parse(startsAt) !== Date.parse(booking.starts_at);
      if (moving && !(await ownerTimesFor(booking)).some((day) => day.slots.some((slot) => Date.parse(slot) === Date.parse(startsAt)))) {
        throw new BookingProblem(409, "time_unavailable", "That time isn't free any more. Please choose another.");
      }
      const start = moving ? Date.parse(startsAt) : Date.parse(booking.starts_at);
      const end = start + durationOf(booking);
      if (await confirmedIn(booking.id, start, end + gapOf(booking))) {
        throw new BookingProblem(409, "time_taken", "Another session is already confirmed at this time. Confirm this one at another time, or decline it.");
      }

      try {
        await razorpay.capture(payment.razorpay_payment_id, payment.amount_paise);
      } catch (error) {
        console.error("capture failed", error);
        const message = error instanceof RazorpayError ? error.message : "Razorpay couldn't charge the payment.";
        throw new BookingProblem(502, "capture_failed", message);
      }
      await db.update(`payments?id=eq.${payment.id}`, { status: "captured", captured_at: iso(now()) });

      let calendar: "added" | "not_connected" | "failed" = "not_connected";
      let patch: Record<string, string | null> = moving ? { starts_at: iso(start), ends_at: iso(end) } : {};
      if (google.configured && (await google.status()).connected) {
        try {
          const event = await meetEventFor(booking, start, end);
          patch = { ...patch, meet_url: event.meetUrl, calendar_event_id: event.eventId };
          calendar = "added";
        } catch (error) {
          console.error("calendar event failed", error);
          calendar = "failed";
        }
      }

      let moved: BookingRow | null;
      try {
        moved = await move(booking, ["awaiting_approval"], "confirmed", moving ? "confirmed_new_time" : "confirmed", {
          note: moving ? booking.starts_at : undefined,
          patch,
        });
      } catch (error) {
        if (!(error instanceof DbError && error.code === OVERLAP)) throw error;
        // Another session was confirmed in this time a moment ago: give the money back.
        console.error(`confirm raced for ${booking.id}; refunding`);
        if (typeof patch.calendar_event_id === "string") await google.deleteEvent(patch.calendar_event_id).catch(() => undefined);
        await refund(booking, { ...payment, status: "captured" }, payment.amount_paise, "time_taken");
        throw new BookingProblem(409, "time_taken", "Another session was just confirmed at this time.");
      }
      if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
      await send(moved.contact_email, bookingConfirmedEmail({ ...(await context(moved)), previous: moving ? booking.starts_at : undefined }), `confirmed-${moved.id}`);
      return { booking: toPublic(moved, await paymentOf(moved.id)), calendar };
    },

    /**
     * A meeting link for a confirmed session that has none (it was confirmed
     * before Google Calendar was connected, or making the event failed): a
     * calendar event with a new Meet (Google invites the client), or a Meet
     * link Siddhesh `pasted`. Either way the client is emailed the link, and
     * the website and the dashboard show it.
     */
    addMeet: async (bookingId: string, pasted?: string): Promise<{ booking: PublicBooking; calendar: "added" | "pasted" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "confirmed") throw new BookingProblem(409, "not_confirmed", "Only a confirmed session gets a meeting link.");
      if (Date.parse(booking.ends_at) <= now()) throw new BookingProblem(409, "ended", "This session has already ended.");
      if (booking.meet_url) throw new BookingProblem(409, "has_meet", "This session already has a meeting link.");

      let patch: Record<string, string>;
      if (pasted) {
        patch = { meet_url: pasted };
      } else {
        if (booking.calendar_event_id) {
          throw new BookingProblem(409, "meet_missing", "This session is in the calendar without a Meet link. Paste a link instead.");
        }
        if (!google.configured || !(await google.status()).connected) {
          throw new BookingProblem(409, "not_connected", "Connect Google Calendar first, or paste a link.");
        }
        let event: Awaited<ReturnType<typeof meetEventFor>>;
        try {
          event = await meetEventFor(booking, Date.parse(booking.starts_at), Date.parse(booking.ends_at));
        } catch (error) {
          console.error("calendar event failed", error);
          throw new BookingProblem(502, "calendar_failed", "Google Calendar couldn't make the event. Try again, or paste a link.");
        }
        if (!event.meetUrl) {
          await db.update(`bookings?id=eq.${q(booking.id)}`, { calendar_event_id: event.eventId });
          throw new BookingProblem(502, "meet_missing", "The event is in the calendar, but Google gave no Meet link. Paste a link instead.");
        }
        patch = { meet_url: event.meetUrl, calendar_event_id: event.eventId };
      }

      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}&status=eq.confirmed&meet_url=is.null`, patch);
      if (!updated) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");
      await db.insert("booking_events", { booking_id: booking.id, kind: "meet_added", from_status: "confirmed", to_status: "confirmed" });
      await send(updated.contact_email, meetLinkEmail(await context(updated)), `meet-${updated.id}`);
      return { booking: toPublic(updated, await paymentOf(updated.id)), calendar: pasted ? "pasted" : "added" };
    },

    /**
     * Siddhesh moves a confirmed session to another open time (agreed with the
     * client). The calendar event moves too (Google tells the client), and the
     * client gets an email with the new time.
     */
    reschedule: async (bookingId: string, startsAt: string): Promise<{ booking: PublicBooking; calendar: "moved" | "not_connected" | "failed" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "confirmed") {
        throw new BookingProblem(409, "not_confirmed", "Only a confirmed session can be moved. Confirm a request at another time instead.");
      }
      if (Date.parse(booking.starts_at) <= now()) throw new BookingProblem(409, "started", "This session has already started.");
      if (Date.parse(startsAt) === Date.parse(booking.starts_at)) return { booking: await publicById(booking.id), calendar: "not_connected" };
      if (!(await ownerTimesFor(booking)).some((day) => day.slots.some((slot) => Date.parse(slot) === Date.parse(startsAt)))) {
        throw new BookingProblem(409, "time_unavailable", "That time isn't free any more. Please choose another.");
      }

      const start = Date.parse(startsAt);
      const end = start + durationOf(booking);
      let moved: BookingRow | null;
      try {
        moved = await move(booking, ["confirmed"], "confirmed", "rescheduled", {
          note: booking.starts_at,
          patch: { starts_at: iso(start), ends_at: iso(end) },
        });
      } catch (error) {
        if (error instanceof DbError && error.code === OVERLAP) {
          throw new BookingProblem(409, "time_taken", "Another session was just confirmed at this time.");
        }
        throw error;
      }
      if (!moved) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");

      let calendar: "moved" | "not_connected" | "failed" = "not_connected";
      if (booking.calendar_event_id) {
        try {
          await google.moveEvent(booking.calendar_event_id, iso(start), iso(end));
          calendar = "moved";
        } catch (error) {
          console.error("calendar event not moved", error);
          calendar = "failed";
        }
      }
      await send(moved.contact_email, bookingMovedEmail({ ...(await context(moved)), previous: booking.starts_at }), `moved-${moved.id}-${start}`);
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
        await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), note: trimmed }), `declined-${booking.id}`);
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
          bookingDeclinedEmail({ ...(await context(booking)), note: trimmed, refundPaise: payment ? payment.amount_paise - payment.refunded_paise : 0 }),
          `declined-${booking.id}`,
        );
      } else {
        throw new BookingProblem(409, "not_awaiting", "This booking can't be declined now.");
      }
      return publicById(booking.id);
    },

    /**
     * Tells the client that Siddhesh shared notes from their session (the
     * note and files are already saved from the dashboard): an email with a
     * link to their account, and the time recorded. Each share sends again,
     * as the notes may have changed.
     */
    shareNotes: async (bookingId: string, files: number): Promise<{ sharedAt: string }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const [note] = await db.select<{ body: string }>(`session_notes?select=body&booking_id=eq.${q(bookingId)}`);
      if (!note?.body.trim() && files === 0) throw new BookingProblem(409, "no_notes", "Write a note or add a file first.");
      const sent = await sendEmail(env, fetcher, booking.contact_email, sessionNotesEmail({ ...(await context(booking)), files }), `notes-${booking.id}-${now()}`);
      if (!sent) throw new BookingProblem(502, "email_failed", "The email couldn't be sent. Please try again.");
      await db.rpc("mark_session_notes_shared", { p_booking: bookingId });
      return { sharedAt: iso(now()) };
    },

    /**
     * The scheduled sweep: frees lapsed holds, declines bookings not confirmed
     * in time (their payments are released), completes finished sessions,
     * then emails reminders and review requests.
     */
    sweep: async (): Promise<SweepResponse> => {
      const expired = await db.rpc<number>("expire_stale_holds");
      const due = await db.select<BookingRow>(`bookings?select=*&status=eq.awaiting_approval&confirm_by=lt.${q(iso(now()))}`);
      let declined = 0;
      for (const booking of due) {
        const moved = await move(booking, ["awaiting_approval"], "declined", "auto_declined");
        if (!moved) continue;
        declined += 1;
        await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), late: true }), `declined-${booking.id}`);
      }
      const completed = await db.rpc<number>("complete_past_bookings");
      const reminded = await sendReminders();
      const reviewsAsked = await askForReviews();
      return { ok: true, expired, declined, completed, reminded, reviewsAsked };
    },
  };
};

export type BookingService = ReturnType<typeof createBookingService>;
