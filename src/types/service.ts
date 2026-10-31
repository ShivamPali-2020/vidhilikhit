/**
 * Language-independent facts about consultations (`src/config/services.config.ts`).
 *
 * Self-contained (no imports): the backend reads the same config, so the price
 * it charges is the price the site shows.
 */

/** Life areas used to filter consultations. */
export type ServiceCategory = "life" | "career" | "love" | "marriage" | "wealth" | "home" | "quick";

/** Illustration shown on a consultation's card (mapped to an icon in `ServiceIcon`). */
export type ServiceIconName =
  | "chart"
  | "briefcase"
  | "heart"
  | "scroll"
  | "rings"
  | "gem"
  | "question"
  | "store"
  | "home";

/**
 * What a consultation's booking form asks for besides contact details:
 * the client's birth details, two people's (Match Making), a property
 * address (Vastu), or just the question (Prasna).
 */
export type BookingAsks = "birth" | "couple" | "property" | "question";

/** Language-independent facts about one consultation. */
export type ServiceConfig = {
  /** URL segment: `/services/<slug>/`. Kept from the old site where possible. */
  slug: string;
  durationMinutes: number;
  /** Price in rupees (IST/₹ everywhere). */
  priceInr: number;
  categories: readonly ServiceCategory[];
  icon: ServiceIconName;
  /** Highlighted with a badge in listings. */
  featured?: boolean;
  asks: BookingAsks;
};
