import type { ContactContent, SectionDefinition } from "@/types";
import { Contact } from "./Contact";
import { contactSchema, contactVariants } from "./contact.schema";

/** Registry entry for the contact section. */
export const contactSection: SectionDefinition<ContactContent> = {
  schema: contactSchema,
  variants: contactVariants,
  component: Contact,
};
