import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/** Content of the "Meet Siddhesh" section (home teaser and About page story). */
export const meetSiddheshSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  intro: z.string().min(1),
  /** Longer story paragraphs, shown in the `story` variant. */
  story: z.array(z.string().min(1)).default([]),
  /** His own words, shown as a pull quote. */
  quote: z.string().min(1).optional(),
  image: z.object({
    /** Path under `public/`, pre-optimised (WebP). */
    src: z.string().startsWith("/"),
    alt: z.string().min(1),
  }),
  /** Floating badge on the portrait. Real facts only (e.g. "10+" / "years of practice"). */
  badge: z.object({ value: z.string().min(1), label: z.string().min(1) }),
  timeline: z.array(z.object({ title: z.string().min(1), text: z.string().min(1) })).min(2).max(5),
  specialitiesLabel: z.string().min(1),
  specialities: z.array(z.string().min(1)).max(8).default([]),
  /** e.g. "Consults in English, हिंदी and मराठी". */
  languages: z.string().min(1).optional(),
  cta: ctaSchema.optional(),
});

export type MeetSiddheshContent = z.infer<typeof meetSiddheshSchema>;

/** `default`: compact (home). `story`: adds story paragraphs and quote (About page). */
export const meetSiddheshVariants = ["default", "story"] as const;
