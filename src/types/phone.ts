/**
 * Phone numbers with a country code (`src/lib/phone/`). Saved in the
 * international form, e.g. "+919876543210".
 */

/** A country the phone field offers: [ISO code, calling code, trunk prefix, mobile number lengths]. */
export type PhoneCountry = readonly [iso: string, code: string, trunk: string, lengths: readonly number[]];

/** The phone field while it's being edited: the chosen country and the number as typed. */
export type PhoneDraft = {
  /** ISO code, e.g. "IN". */
  country: string;
  number: string;
};
