import type { OfferLabels, ServiceCategory, ServiceIconName, UiDictionary } from "@/types";

/** Everything a consultation card shows, already formatted (safe to send to the browser). */
export type ConsultationCardData = {
  slug: string;
  name: string;
  summary: string;
  includes: string[];
  icon: ServiceIconName;
  categories: readonly ServiceCategory[];
  featured: boolean;
  /** The regular price (a running sale shows beside it, `OfferPrice`). */
  priceInr: number;
  price: string;
  duration: string;
  bookHref: string;
  /** Its own page; null for a combo (everything is on the card). */
  detailHref: string | null;
  /** A combo: how many consultations, "Worth"/"Save" and its ribbon, already in words. */
  combo?: ComboCardInfo;
  /** Added to the WhatsApp booking message: a combo's "Details to send: …". */
  whatsappExtra?: string;
};

/** What a combo's card shows besides a consultation's, already formatted. */
export type ComboCardInfo = {
  /** How many consultations, "3 consultations" and "3-in-1". */
  count: number;
  consultations: string;
  inOne: string;
  /** Its Worth in rupees when above the price (the price ladder crosses it out), else null. */
  worthInr: number | null;
  /** "Worth ₹12,497" and "Save ₹2,498", when its Worth is above the price. */
  worth: string | null;
  save: string | null;
  /** A short ribbon ("Most loved"). */
  ribbon: string | null;
  /** The single consultations it covers, by name (empty when Siddhesh didn't list them). */
  parts: string[];
};

/** Labels the interactive part needs, from `ui.json` → `services` and `services.json` → `categories`. */
export type ConsultationLabels = {
  categories: Record<ServiceCategory | "all", string>;
  filter: string;
  whatYouGet: string;
  showLess: string;
  details: string;
  book: string;
  bookShort: string;
  featured: string;
  offers: OfferLabels;
  /** The WhatsApp message while a sale runs (`ui.json` → `booking.whatsappOffer`). */
  whatsappOffer: string;
  /** Combos' badge, "What's included" and their filter chip (`ui.json` → `services.combo`). */
  combo: Pick<UiDictionary["services"]["combo"], "badge" | "included" | "filter" | "parts" | "packages" | "packagesText" | "singles">;
};
