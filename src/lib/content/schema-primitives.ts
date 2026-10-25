import { z } from "zod";

/**
 * Building blocks reused by section content schemas.
 */

/**
 * A link written in content. Site paths are language-free (`/kundli/`) and get
 * the current language added when rendered; `#anchors`, `tel:`, `mailto:` and
 * `https:` links are used as they are.
 */
export const hrefSchema = z
  .string()
  .regex(/^(\/|#|https:\/\/|tel:|mailto:)/, "Must start with /, #, https://, tel: or mailto:");

/** A call-to-action button: visible label + where it goes. */
export const ctaSchema = z.object({
  label: z.string().min(1),
  href: hrefSchema,
});

export type Cta = z.infer<typeof ctaSchema>;

/** The form card of a free tool. */
export const toolFormSchema = z.object({
  title: z.string().min(1),
  text: z.string().min(1).optional(),
  /** Submit button. */
  submit: z.string().min(1),
  /** Reassurance under the button (calculated in the browser, nothing stored). */
  privacy: z.string().min(1),
});

/** The "talk to Siddhesh" card under a tool's results. */
export const toolCtaSchema = z.object({
  title: z.string().min(1),
  text: z.string().min(1),
  label: z.string().min(1),
  href: hrefSchema,
});

export type ToolForm = z.infer<typeof toolFormSchema>;
export type ToolCta = z.infer<typeof toolCtaSchema>;
