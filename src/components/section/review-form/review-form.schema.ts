import { z } from "zod";

const text = z.string().min(1);

/**
 * Content of the review form (`/review/`): where past clients share their
 * experience. Reviews wait for approval in the dashboard before they show.
 */
export const reviewFormSchema = z.object({
  /** The card's heading over the form. */
  title: text,
  name: text,
  /** Under the name: how it will be shown. */
  nameHint: text,
  place: text,
  service: text,
  servicePlaceholder: text,
  text: text,
  textPlaceholder: text,
  textHint: text,
  reference: text,
  referenceHint: text,
  email: text,
  emailHint: text,
  /** The optional social account, and whether to show it with the review. */
  social: text,
  socialNetwork: text,
  socialHandle: text,
  socialHandleHint: text,
  socialPublic: text,
  socialPublicHint: text,
  socialInvalid: text,
  consent: text,
  submit: text,
  sending: text,
  required: text,
  tooShort: text,
  consentRequired: text,
  error: text,
  /** Too many reviews are waiting (the database stops taking them for a while). */
  busy: text,
  /** "{name}": the client's name. */
  thanksTitle: text,
  thanksText: text,
  again: text,
  home: text,
  /** Beside the form: what happens to a review. */
  promise: z.array(text).min(1).max(4),
});

export type ReviewFormContent = z.infer<typeof reviewFormSchema>;

/** One layout. */
export const reviewFormVariants = ["default"] as const;
