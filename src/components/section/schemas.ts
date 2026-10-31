import type { z } from "zod";
import type { SectionType } from "@/types";
import { accountSchema } from "./account/account.schema";
import { consultationsSchema } from "./consultations/consultations.schema";
import { contactSchema } from "./contact/contact.schema";
import { faqSchema } from "./faq/faq.schema";
import { finalCtaSchema } from "./final-cta/final-cta.schema";
import { heroSchema } from "./hero/hero.schema";
import { journeySchema } from "./journey/journey.schema";
import { kundliToolSchema } from "./kundli-tool/kundli-tool.schema";
import { legalSchema } from "./legal/legal.schema";
import { manglikToolSchema } from "./manglik-tool/manglik-tool.schema";
import { meetSiddheshSchema } from "./meet-siddhesh/meet-siddhesh.schema";
import { milanToolSchema } from "./milan-tool/milan-tool.schema";
import { pageHeroSchema } from "./page-hero/page-hero.schema";
import { panchangToolSchema } from "./panchang-tool/panchang-tool.schema";
import { rashifalHubSchema } from "./rashifal-hub/rashifal-hub.schema";
import { rashifalWheelSchema } from "./rashifal-wheel/rashifal-wheel.schema";
import { remediesSchema } from "./remedies/remedies.schema";
import { reviewFormSchema } from "./review-form/review-form.schema";
import { reviewsSchema } from "./reviews/reviews.schema";
import { skyTodaySchema } from "./sky-today/sky-today.schema";
import { toolkitSchema } from "./toolkit/toolkit.schema";

/**
 * Every section's content schema, without its component: the dashboard's page
 * editor builds its forms from these and checks drafts with them. (The full
 * `registry.ts` also imports the components, which load data at build time.)
 * `registry.test.ts` checks both use the same schemas.
 */
export const sectionSchemas: { [K in SectionType]: z.ZodType } = {
  hero: heroSchema,
  "page-hero": pageHeroSchema,
  consultations: consultationsSchema,
  "meet-siddhesh": meetSiddheshSchema,
  journey: journeySchema,
  reviews: reviewsSchema,
  "review-form": reviewFormSchema,
  remedies: remediesSchema,
  faq: faqSchema,
  "final-cta": finalCtaSchema,
  contact: contactSchema,
  legal: legalSchema,
  "kundli-tool": kundliToolSchema,
  "manglik-tool": manglikToolSchema,
  "milan-tool": milanToolSchema,
  "panchang-tool": panchangToolSchema,
  "rashifal-hub": rashifalHubSchema,
  "rashifal-wheel": rashifalWheelSchema,
  "sky-today": skyTodaySchema,
  toolkit: toolkitSchema,
  account: accountSchema,
};
