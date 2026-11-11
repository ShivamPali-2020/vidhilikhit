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
  /** Combos ignore it (their own `combo.form` is the form). */
  asks: BookingAsks;
  /** Set on combos only (`docs/catalogs/SKILL.md` → Combos). */
  combo?: ComboConfig;
  /**
   * A single consultation's extra questions (Siddhesh's own, asked after its
   * built-in form, made with the same form builder as a combo's). Combos
   * never have them: their `combo.form` is the whole form.
   */
  questions?: ComboFormItem[];
};

/** Words Siddhesh types for a combo's form, in English and optionally Hindi and Marathi (English shows where those are empty). */
export type ComboWords = { en: string; hi?: string; mr?: string };

/** What a combo's form field asks for: a date, a time, one line of text, a paragraph, or a place (the Kundli tools' search). */
export type ComboFieldType = "date" | "time" | "text" | "textarea" | "location";

/** One question on a combo's form. Its `id` never changes, so answers stay readable after edits. */
export type ComboField = {
  id: string;
  type: ComboFieldType;
  label: ComboWords;
  required: boolean;
};

/** A titled group of fields ("Person 2 details"), shown open or as an accordion the client taps to open. */
export type ComboSection = {
  id: string;
  type: "section";
  title: ComboWords;
  accordion: boolean;
  fields: ComboField[];
};

/** A combo's form: fields on their own and sections, in order. */
export type ComboFormItem = ComboField | ComboSection;

/**
 * What makes a consultation a combo: several consultations in one sitting,
 * set up by Siddhesh in the dashboard (none come with the site). Independent
 * of the single consultations: its words, price, length and form are its own.
 */
export type ComboConfig = {
  /** How many consultations it covers (the card's "3 consultations"; refunds suggest the paid amount split by it). */
  consultations: number;
  /** What the parts would cost on their own, typed by Siddhesh: the card shows "Worth ₹X · Save ₹Y" when it's above the price. */
  worthInr?: number;
  /** A short ribbon on the card ("Most loved", "Family"). */
  ribbon?: ComboWords;
  /**
   * The single consultations it covers (their slugs), optional. When set,
   * its Worth is their current prices added up (`comboWorth`), so a crossed-out
   * Worth is always a real price; `worthInr` is the typed fallback.
   */
  parts?: string[];
  form: ComboFormItem[];
};
