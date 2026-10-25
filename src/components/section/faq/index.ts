import type { FaqContent, SectionDefinition } from "@/types";
import { Faq } from "./Faq";
import { faqSchema, faqVariants } from "./faq.schema";

/** Registry entry for the FAQ section. */
export const faqSection: SectionDefinition<FaqContent> = {
  schema: faqSchema,
  variants: faqVariants,
  component: Faq,
};
