import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

const text = z.string().min(1);

/** Messages for each sign-in problem (`SignInProblem` in `src/lib/account/auth.ts`). */
const problemsSchema = z.object({
  invalidEmail: text,
  rateLimited: text,
  badCode: text,
  linkExpired: text,
  network: text,
  unavailable: text,
  googleFailed: text,
  generic: text,
});

/** Labels for every booking status (`public.booking_status`). */
const statusesSchema = z.object({
  held: text,
  awaiting_approval: text,
  confirmed: text,
  completed: text,
  no_show: text,
  declined: text,
  refund_pending: text,
  refunded: text,
  expired: text,
  cancelled: text,
});

/** Content of the account page: the sign-in card, and the account once signed in. */
export const accountSchema = z.object({
  signIn: z.object({
    title: text,
    text: text,
    /** Up to three reasons to sign in, shown beside the form. */
    benefits: z.array(text).max(3),
    email: text,
    emailPlaceholder: text,
    sendCode: text,
    sending: text,
    codeTitle: text,
    /** "{email}" is the address the code went to. */
    codeText: text,
    /** Under it: the email's button signs in without typing the code. */
    linkHint: text,
    code: text,
    paste: text,
    verify: text,
    verifying: text,
    resend: text,
    /** "{seconds}" until a new code can be sent. */
    resendIn: text,
    changeEmail: text,
    or: text,
    google: text,
    privacy: text,
    /** Under a failed Google sign-in: what Supabase or Google said, as given. */
    reason: text,
    problems: problemsSchema,
  }),
  account: z.object({
    /** "{name}" is the person's first name. */
    greeting: text,
    greetingNoName: text,
    /** "{email}" is the signed-in address. */
    signedInAs: text,
    signOut: text,
    roles: z.object({ owner: text, admin: text }),
    adminNote: text,
    /** Owner and admins: the link to `/dashboard/`. */
    openDashboard: text,
    loading: text,
    loadError: text,
    retry: text,
    /** Workspace tabs inside the account sanctuary. */
    tabs: z.object({ overview: text, bookings: text, plans: text, kundlis: text, details: text }),
    /** Quick pulse tiles and actions in the top welcome band: "{count}". */
    hero: z.object({ bookNow: text, nextSession: text, creditsLeft: text, creditLeft: text, addBirth: text, seeAll: text }),
    /** The person's rashi with links to its reading, their Kundli and Milan. */
    forYou: z.object({
      title: text,
      rashi: text,
      today: text,
      kundli: text,
      milan: text,
      empty: text,
      emptyCta: text,
    }),
    bookings: z.object({
      /** A combo booking's mark: "{count}". */
      combo: text,
      title: text,
      empty: text,
      emptyCta: ctaSchema,
      guestNote: text,
      /** "{reference}" is the booking code, e.g. VL-7K3Q9M. */
      reference: text,
      /** "Join" for a link that isn't Google Meet: "{platform}" in `joinOn`. */
      joinOn: text,
      joinLink: text,
      join: text,
      statuses: statusesSchema,
      /** Opens the booking's status page. */
      open: text,
      cancel: text,
      cancelTitle: text,
      /** Before confirmation: "{amount}" held is released. */
      cancelRelease: text,
      /** After confirmation: "{amount}", "{percent}" refunded. */
      cancelRefund: text,
      /** Free (an offer): nothing was paid. */
      cancelFree: text,
      /** Under 24 hours: nothing back. */
      cancelNoRefund: text,
      /** Under 24 hours: move it once for free instead. */
      cancelLate: text,
      moveInstead: text,
      /** Pre-filled WhatsApp message; "{reference}". */
      moveMessage: text,
      cancelConfirm: text,
      cancelConfirmNoRefund: text,
      keep: text,
      /** What Siddhesh shared after the session: a heading over his note and the files he emailed. */
      notesTitle: text,
      /** The files emailed with the note: "{date}", "{names}". */
      filesEmailed: text,
      cancelling: text,
      cancelDone: text,
      cancelError: text,
      /** Changing what they shared (and their WhatsApp number) before the session. */
      edit: z.object({
        button: text,
        title: text,
        text: text,
        address: text,
        question: text,
        note: text,
        phone: text,
        required: text,
        /** A combo's form: optional questions, and an accordion's progress ("{done} of {total} filled"). */
        optional: text,
        filled: text,
        /** Above a single consultation's extra questions. */
        extra: text,
        save: text,
        saving: text,
        close: text,
        loading: text,
        saved: text,
        error: text,
      }),
      /** "{deadline}". */
      confirmBy: text,
      /** On a waiting or confirmed booking still to come: how to change its time (a WhatsApp message to Siddhesh, `moveMessage`). */
      changeTime: text,
      changeTimeLink: text,
      /** A payment link Siddhesh sent: "{deadline}" in `payBy`. */
      payBy: text,
      pay: text,
      /** "{offer} saved you {amount}"; "Free with {offer}". */
      payment: z.object({ held: text, charged: text, refunded: text, released: text, failed: text, outside: text, free: text, saved: text, freeOffer: text, subscription: text }),
      spotlight: text,
      filters: z.object({ upcoming: text, completed: text, past: text, all: text }),
      emptyFilter: text,
      /** Server-paged bookings controls (page size 10): "{from}", "{to}", "{total}", "{page}", "{pages}". */
      pagination: z.object({
        previous: text,
        next: text,
        showing: text,
        pageOf: text,
        loading: text,
        error: text,
      }),
    }),
    kundlis: z.object({
      title: text,
      empty: text,
      emptyCta: ctaSchema,
      open: text,
      remove: text,
    }),
    profile: z.object({
      title: text,
      text: text,
      name: text,
      gender: text,
      genders: z.object({ male: text, female: text }),
      /** Under the gender switch: what it is used for. */
      genderHint: text,
      phone: text,
      phonePlaceholder: text,
      language: text,
      birthTitle: text,
      birthText: text,
      save: text,
      saving: text,
      saved: text,
      error: text,
    }),
    /** Marketing emails: the client's own yes or no (never on until they say so). */
    marketing: z.object({ title: text, text: text, on: text, off: text, isOn: text, working: text, failed: text }),
    /** Heading for the notifications, email and app preferences card. */
    preferences: z.object({ title: text, text: text }),
    /** The loyalty "Your journey" card: "{count}", "{s}" (plural), "{badge}". */
    journey: z.object({ title: text, none: text, badges: text, next: text, nextOne: text, milestones: text, years: text, year: text, nthSession: text, firstSession: text, firstPlan: text, sessionsDone: text }),
    /** The client's plans (docs/subscriptions/SKILL.md): "{count}", "{date}", "{left}", "{total}", "{plan}" where shown. */
    plans: z.object({
      title: text,
      none: z.string(),
      loading: text,
      daysLeft: text,
      dayLeft: text,
      endsOn: text,
      endedOn: text,
      cancelled: text,
      left: text,
      usedUp: text,
      book: text,
      book1: text,
      choose: text,
      how: text,
      renew: text,
      renewHint: text,
      /** Credits given without a plan: their mark, and the line when they end soon (no renewing). */
      creditsMark: text,
      creditsEnding: text,
      activeSection: text,
      pastToggle: text,
      explore: text,
      waiting: text,
      flow: z.object({ title: text, service: text, time: text, details: text, phone: text, confirm: text, sending: text, booked: text, noTimes: text, error: text, usedUp: text, close: text, viewBooking: text,
        /** The profile lacks what this booking needs ("{items}"): fill it in here, or complete the profile. */
        incomplete: text,
        completeProfile: text,
        /** Confirm pressed with something missing ("{items}"). */
        missing: text,
        items: z.object({ time: text, phone: text, birth: text, partner: text, address: text, question: text, answers: text }),
      }),
    }),
  }),
});

export type AccountContent = z.infer<typeof accountSchema>;

export const accountVariants = ["default"] as const;
