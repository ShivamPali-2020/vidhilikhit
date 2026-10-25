import type { ConsultationsContent, SectionDefinition } from "@/types";
import { Consultations } from "./Consultations";
import { consultationsSchema, consultationsVariants } from "./consultations.schema";

/** Registry entry for the consultations section. */
export const consultationsSection: SectionDefinition<ConsultationsContent> = {
  schema: consultationsSchema,
  variants: consultationsVariants,
  component: Consultations,
};
