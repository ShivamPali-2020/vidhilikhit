import type { LegalContent, SectionDefinition } from "@/types";
import { Legal } from "./Legal";
import { legalSchema, legalVariants } from "./legal.schema";

/** Registry entry for policy documents. */
export const legalSection: SectionDefinition<LegalContent> = {
  schema: legalSchema,
  variants: legalVariants,
  component: Legal,
};
