import type { ServiceCategory, ServiceIconName } from "@/types";

/** Everything a consultation card shows, already formatted (safe to send to the browser). */
export type ConsultationCardData = {
  slug: string;
  name: string;
  summary: string;
  includes: string[];
  icon: ServiceIconName;
  categories: readonly ServiceCategory[];
  featured: boolean;
  price: string;
  duration: string;
  bookHref: string;
  detailHref: string;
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
};
