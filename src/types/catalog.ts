/**
 * Types for the catalogs several pages share: consultations (services),
 * remedies and reviews.
 *
 * Numbers that are the same in every language (price, duration, categories)
 * live in `src/config/*.config.ts`; the words live in
 * `src/content/<lang>/{services,remedies}.json`. See `docs/catalogs/SKILL.md`.
 */
import type { RemedyText, Review, ServicesCatalog, ServiceText } from "@/lib/catalog/schemas";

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
};

/** A consultation with its text in one language. */
export type Service = ServiceConfig & ServiceText;

/** The six remedy traditions on the Remedies page. */
export type RemedyId = "yantra" | "mantra" | "gemology" | "vedic" | "self-alignment" | "tantra";

/** Language-independent facts about one remedy. */
export type RemedyConfig = {
  id: RemedyId;
  /** Slug of the consultation that leads to this remedy. */
  relatedService: string;
};

/** A remedy with its text in one language. */
export type Remedy = RemedyConfig & RemedyText;

export type { RemedyText, Review, ServicesCatalog, ServiceText };
