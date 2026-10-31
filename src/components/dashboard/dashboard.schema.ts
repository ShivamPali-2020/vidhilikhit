import { z } from "zod";
import rawContent from "@/content/dashboard.json";
import { bookingSchema } from "@/components/section/booking/booking.schema";

const text = z.string().min(1);

/** One label per booking status (`public.booking_status`). */
const perStatus = z.object({
  held: text,
  awaiting_approval: text,
  confirmed: text,
  completed: text,
  no_show: text,
  declined: text,
  cancelled: text,
  refund_pending: text,
  refunded: text,
  expired: text,
});

/**
 * Every word of Siddhesh's dashboard (`src/content/dashboard.json`). The
 * dashboard is in English only (docs/dashboard/SKILL.md), so there is one file.
 */
export const dashboardSchema = z.object({
  meta: z.object({ title: text, description: text }),
  /** Beside the logo in the top bar. */
  brand: text,
  nav: z.object({ label: text, home: text, bookings: text, site: text, signOut: text }),
  /** Signed out, not an admin, or loading. "{email}" in `notAllowedText`. */
  gate: z.object({
    checking: text,
    signedOutTitle: text,
    signedOutText: text,
    signIn: text,
    notAllowedTitle: text,
    notAllowedText: text,
    account: text,
    error: text,
    retry: text,
  }),
  home: z.object({
    /** "{name}": first name. */
    greeting: text,
    greetingNoName: text,
    loading: text,
    stats: z.object({ requests: text, today: text, week: text }),
    requests: z.object({ title: text, text: text, empty: text }),
    sessions: z.object({ title: text, today: text, tomorrow: text, empty: text, all: text }),
  }),
  calendar: z.object({
    title: text,
    /** "{email}": the connected Google account. */
    connected: text,
    notConnected: text,
    connect: text,
    reconnect: text,
    disconnect: text,
    opening: text,
    loading: text,
    notSetUp: text,
    error: text,
    results: z.object({ connected: text, denied: text, missing_scope: text, failed: text }),
  }),
  bookings: z.object({
    title: text,
    text: text,
    search: text,
    tabs: z.object({ requests: text, upcoming: text, past: text, closed: text }),
    empty: text,
    /** "{query}". */
    noMatch: text,
    loading: text,
  }),
  booking: z.object({
    back: text,
    loading: text,
    notFound: text,
    statuses: perStatus,
    when: text,
    service: text,
    /** "{language}". */
    language: text,
    languages: z.object({ en: text, hi: text, mr: text }),
    /** "{deadline}". */
    confirmBy: text,
    /** "{name}": the client of the confirmed session in this time. */
    taken: text,
    takenText: text,
    othersOne: text,
    /** "{count}". */
    othersMany: text,
    contact: z.object({ title: text, call: text, whatsapp: text, email: text }),
    details: z.object({ title: text, birth: text, partner: text, property: text, question: text, none: text }),
    payment: z.object({
      title: text,
      amount: text,
      status: text,
      created: text,
      authorized: text,
      captured: text,
      failed: text,
      refunded: text,
      /** "{amount}". */
      partlyRefunded: text,
      razorpay: text,
      method: text,
      refunds: text,
      refundStatuses: z.object({ pending: text, processed: text, failed: text }),
      released: text,
    }),
    history: z.object({
      title: text,
      /** The first line: the client made the request. */
      created: text,
      /** By `booking_events.kind`; "{from}" is the earlier time where there is one. */
      kinds: z.record(z.string(), text),
      other: text,
      /** "{note}". */
      note: text,
    }),
    actions: z.object({
      confirm: text,
      confirmAt: text,
      decline: text,
      reschedule: text,
      cancelRefund: text,
      join: text,
      details: text,
      back: text,
      working: text,
      agreeFirst: text,
      /** "{time}". */
      confirmAtButton: text,
      /** "{time}". */
      rescheduleButton: text,
      chooseTime: text,
      declineNote: text,
      declineNotePlaceholder: text,
      declineConfirm: text,
      cancelRefundText: text,
      cancelRefundConfirm: text,
    }),
    done: z.object({
      confirmed: text,
      confirmedNoMeet: text,
      confirmedCalendarFailed: text,
      moved: text,
      movedCalendarFailed: text,
      declined: text,
      refunded: text,
    }),
    errors: z.object({ time_taken: text, time_unavailable: text, generic: text }),
  }),
  /** The time picker's labels (same shape as the booking page's). */
  time: bookingSchema.shape.time,
});

export type DashboardContent = z.infer<typeof dashboardSchema>;

/** The dashboard's words, checked at build time. */
export const getDashboardContent = (): DashboardContent => dashboardSchema.parse(rawContent);
