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
