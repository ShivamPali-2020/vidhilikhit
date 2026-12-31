import { z } from "zod";

const text = z.string().min(1);

/** One line per booking status (`public.booking_status`). */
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
 * Words of the booking page (`/book/<slug>/`) and its status page
 * (`/book/status/?id=…`), in `book.json` → `sections.booking`.
 * Placeholders: `{service}`, `{amount}`, `{time}`, `{date}`, `{deadline}`,
 * `{reference}`, `{email}`, `{current}`, `{total}`, `{count}`.
 */
export const bookingSchema = z.object({
  eyebrow: text,
  /** The page `<h1>`; `{service}`. */
  title: text,
  intro: text,
  steps: z.object({ time: text, details: text, contact: text, pay: text }),
  /** "Step {current} of {total}". */
  stepOf: text,
  change: text,
  next: text,
  time: z.object({
    dayLabel: text,
    timeLabel: text,
    today: text,
    tomorrow: text,
    morning: text,
    afternoon: text,
    evening: text,
    /** Under the times: they are India time. */
    zone: text,
    /** For visitors in another time zone: "That's {time} where you are." */
    yourTime: text,
    /** Day chip for screen readers: "{count} open times". */
    openCount: text,
    closed: text,
    noneAtAll: text,
    whatsapp: text,
    loading: text,
    error: text,
    retry: text,
    earlier: text,
    later: text,
  }),
  details: z.object({
    birthTitle: text,
    birthHint: text,
    coupleTitle: text,
    coupleHint: text,
    propertyTitle: text,
    address: text,
    addressPlaceholder: text,
    propertyHint: text,
    questionTitle: text,
    question: text,
    questionPlaceholder: text,
    questionHint: text,
    /** Optional question for the other consultations. */
    note: text,
    notePlaceholder: text,
    required: text,
    fromSaved: text,
    /** A combo's form (Siddhesh's own questions). */
    comboHint: text,
    optional: text,
    /** An accordion section's progress: "{done} of {total} filled". */
    filled: text,
    comboEmpty: text,
    /** Above a single consultation's extra questions (Siddhesh's own, after its usual form). */
    extra: text,
  }),
  contact: z.object({
    title: text,
    name: text,
    email: text,
    phone: text,
    phonePlaceholder: text,
    phoneHint: text,
    nameRequired: text,
    emailInvalid: text,
    phoneRequired: text,
    /** "{email}": the booking goes into this account. */
    signedIn: text,
    guest: text,
    signIn: text,
    /** The unticked box: "Send me offers and festival greetings by email". */
    marketing: text,
  }),
  pay: z.object({
    title: text,
    /** Reassurances above the button. */
    points: z.array(text).min(1),
    /** "{terms}" and "{refund}" become links. */
    agree: text,
    terms: text,
    refund: text,
    /** "Pay {amount}". */
    button: text,
    secure: text,
    /** "Payments secured by {gateway}": the gateway's name (and mark) before `secure`, when known. */
    securedBy: text,
    /** While the time is held for payment: "{time}" left. */
    held: text,
    resume: text,
    expired: text,
    preparing: text,
    verifying: text,
    errors: z.object({
      slotTaken: text,
      payment: text,
      checkout: text,
      network: text,
      notConfigured: text,
      missing: text,
      /** An offer ended or ran out between the quote and paying. */
      priceChanged: text,
      /** A free request of theirs is already waiting. */
      freeWaiting: text,
      /** Pressed too often (the backend's rate limit). */
      tooMany: text,
    }),
    /** The offer code box: "{code} applied", and why a code didn't apply. */
    code: z.object({
      toggle: text,
      label: text,
      placeholder: text,
      apply: text,
      remove: text,
      checking: text,
      applied: text,
      statuses: z.object({
        unknown: text,
        ended: text,
        not_started: text,
        paused: text,
        not_for_this: text,
        not_for_you: text,
        used_up: text,
        already_used: text,
        better_offer_applied: text,
      }),
    }),
    /** The price lines above the button: price, the offer's line ("for you" on personal offers), total. */
    lines: z.object({ price: text, total: text, save: text, forYou: text, free: text, worth: text, comboPrice: text }),
    /** An offer made it free: "Send request" instead of paying; "{offer}" in the points. */
    free: z.object({ button: text, sending: text, sent: text, points: z.array(text).min(1), agree: text }),
    /** A plan credit covers it: the pay step says so and books with the credit; "{plan}" in the title and points. */
    credit: z.object({ title: text, note: text, points: z.array(text).min(1) }),
    /** Shown in Razorpay's window: "{service} · {date}". */
    checkoutDescription: text,
    /**
     * Checking how a payment ended (asking every few seconds, up to 3
     * minutes): "{time}" left in `left`, Razorpay's "{reason}" in `reason`.
     */
    check: z.object({
      checking: text,
      checkingText: text,
      left: text,
      paid: text,
      paidText: text,
      failed: text,
      failedText: text,
      reason: text,
      retry: text,
      timeout: text,
      timeoutText: text,
      checkAgain: text,
      help: text,
    }),
  }),
  summary: z.object({ title: text, when: text, pickTime: text, length: text, mode: text, online: text, total: text, charged: text }),
  statusMeta: z.object({ title: text, description: z.string().min(1).max(200) }),
  status: z.object({
    eyebrow: text,
    loading: text,
    notFound: text,
    error: text,
    retry: text,
    /** "Reference {reference}". */
    reference: text,
    titles: perStatus,
    texts: perStatus,
    /** "Siddhesh confirms by {deadline}." */
    confirmBy: text,
    /** A confirmed session cancelled too late for a refund (status `cancelled`, payment charged). */
    cancelledLate: text,
    /** Cancelled after the client paid Siddhesh directly; cancelled with nothing charged (free, or a payment link never paid). */
    cancelledOutside: text,
    cancelledUnpaid: text,
    /** A payment link Siddhesh sent: "{amount}" in `text` and `button`, "{deadline}", and the Razorpay window's line ("{service}", "{date}"). */
    payLink: z.object({ title: text, text: text, deadline: text, button: text, paying: text, failed: text, checkout: text }),
    timeline: z.object({ paid: text, confirm: text, session: text }),
    payment: z.object({
      held: text,
      charged: text,
      refunded: text,
      refunding: text,
      released: text,
      failed: text,
      pending: text,
      outside: text,
      free: text,
      /** "{offer} saved you {amount}"; an offer at the gateway; "Free with {offer}". */
      offer: text,
      gatewayOffer: text,
      freeOffer: text,
    }),
    /** A combo booking's mark: "{count}". */
    combo: text,
    /** "Join" for a link that isn't Google Meet: "{platform}" (Zoom, Microsoft Teams) in `joinOn`, any other link `joinLink`. */
    joinOn: text,
    joinLink: text,
    join: text,
    addToCalendar: text,
    account: text,
    whatsapp: text,
    /** Pre-filled WhatsApp message: "{reference}". */
    whatsappMessage: text,
    bookAgain: text,
    /** "{time} your time", for visitors abroad. */
    localTime: text,
  }),
});

export type BookingContent = z.infer<typeof bookingSchema>;
