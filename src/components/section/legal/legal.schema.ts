import { z } from "zod";

/** Content of a policy page (privacy, terms, refunds, disclaimer). */
export const legalSchema = z.object({
  /** Date the text last changed, `YYYY-MM-DD`. */
  updated: z.iso.date(),
  /** Label before the date, e.g. "Last updated". */
  updatedLabel: z.string().min(1),
  /** Heading of the on-page contents list. */
  contentsLabel: z.string().min(1),
  intro: z.string().min(1).optional(),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1),
        paragraphs: z.array(z.string().min(1)).default([]),
        list: z.array(z.string().min(1)).default([]),
      }),
    )
    .min(1),
});

export type LegalContent = z.infer<typeof legalSchema>;

/** Visual variants; the first is the default. */
export const legalVariants = ["default"] as const;
