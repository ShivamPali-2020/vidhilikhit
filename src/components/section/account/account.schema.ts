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
    loading: text,
    loadError: text,
    retry: text,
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
      title: text,
      empty: text,
      emptyCta: ctaSchema,
      guestNote: text,
      /** "{reference}" is the booking code, e.g. VL-7K3Q9M. */
      reference: text,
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
      /** Under 24 hours: half back, or move it once for free. */
      cancelLate: text,
      moveInstead: text,
      /** Pre-filled WhatsApp message; "{reference}". */
      moveMessage: text,
      cancelConfirm: text,
      keep: text,
      cancelling: text,
      cancelDone: text,
      cancelError: text,
      /** "{deadline}". */
      confirmBy: text,
      payment: z.object({ held: text, charged: text, refunded: text, released: text, failed: text }),
    }),
    /** Owner and admins: bookings to confirm, upcoming sessions, Google Calendar. */
    owner: z.object({
      title: text,
      text: text,
      toConfirm: text,
      noneToConfirm: text,
      upcoming: text,
      noneUpcoming: text,
      confirmBy: text,
      held: text,
      confirm: text,
      decline: text,
      declineNote: text,
      declineNotePlaceholder: text,
      declineConfirm: text,
      cancelRefund: text,
      cancelRefundConfirm: text,
      back: text,
      working: text,
      done: z.object({ confirmed: text, confirmedNoMeet: text, confirmedCalendarFailed: text, declined: text, refunded: text }),
      error: text,
      call: text,
      whatsapp: text,
      birth: text,
      partner: text,
      property: text,
      question: text,
      join: text,
      calendar: z.object({
        title: text,
        connected: text,
        notConnected: text,
        connect: text,
        reconnect: text,
        disconnect: text,
        opening: text,
        notSetUp: text,
        results: z.object({ connected: text, denied: text, missing_scope: text, failed: text }),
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
  }),
});

export type AccountContent = z.infer<typeof accountSchema>;

export const accountVariants = ["default"] as const;
