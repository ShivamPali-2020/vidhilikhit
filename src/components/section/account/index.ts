import type { AccountContent, SectionDefinition } from "@/types";
import { accountSchema, accountVariants } from "./account.schema";
import { AccountSection } from "./AccountSection";

/** Registry entry for the account page's section (sign-in, then the account). */
export const accountSection: SectionDefinition<AccountContent> = {
  schema: accountSchema,
  variants: accountVariants,
  component: AccountSection,
  top: true,
};
