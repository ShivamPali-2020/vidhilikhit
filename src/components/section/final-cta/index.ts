import type { FinalCtaContent, SectionDefinition } from "@/types";
import { FinalCta } from "./FinalCta";
import { finalCtaSchema, finalCtaVariants } from "./final-cta.schema";

/** Registry entry for the closing call-to-action band. */
export const finalCtaSection: SectionDefinition<FinalCtaContent> = {
  schema: finalCtaSchema,
  variants: finalCtaVariants,
  component: FinalCta,
};
