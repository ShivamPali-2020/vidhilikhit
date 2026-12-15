import { completePhone, phoneDraft } from "@/lib/phone/phone";
import type { BookingAsks, PhoneDraft } from "@/types";

/** Something a credit booking still needs, named to the client. */
export type CreditBookingGap = "time" | "phone" | "birth" | "partner" | "address" | "question" | "answers";

/**
 * The account's saved phone number when it's a complete one, else null (none
 * saved: `completePhone` gives "" for an empty number, which isn't one).
 */
export const savedPhoneOf = (saved: string | null | undefined): string | null => (saved?.trim() ? completePhone(phoneDraft(saved)) || null : null);

/** The number to book with: the saved one, else the one typed on the form (null while incomplete). */
export const phoneToBook = (saved: string | null, typed: PhoneDraft): string | null => saved ?? (completePhone(typed) || null);

/**
 * What the client's profile lacks for this consultation, so the form asks for
 * it and says so: a phone number, and the birth details a chart needs (a
 * couple's partner is never saved, so only their own count).
 */
export const profileGaps = (asks: BookingAsks | null, profile: { phone: string | null; birth: unknown }): CreditBookingGap[] => [
  ...(profile.phone ? [] : (["phone"] as const)),
  ...((asks === "birth" || asks === "couple") && !profile.birth ? (["birth"] as const) : []),
];

/** What's still missing before the request can be sent, in the form's order. */
export const requestGaps = (state: {
  slot: string | null;
  asks: BookingAsks | null;
  birth: boolean;
  partner: boolean;
  address: boolean;
  question: boolean;
  answers: boolean;
  phone: boolean;
}): CreditBookingGap[] => {
  const gaps: CreditBookingGap[] = [];
  if (!state.slot) gaps.push("time");
  if (state.asks === "birth" && !state.birth) gaps.push("birth");
  if (state.asks === "couple" && !(state.birth && state.partner)) gaps.push("partner");
  if (state.asks === "property" && !state.address) gaps.push("address");
  if (state.asks === "question" && !state.question) gaps.push("question");
  if (!state.answers) gaps.push("answers");
  if (!state.phone) gaps.push("phone");
  return gaps;
};
