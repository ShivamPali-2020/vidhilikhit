import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/**
 * Content of the hero section. This schema validates the content files and,
 * in Phase 5, generates the hero's edit form in Siddhesh's dashboard.
 */
export const heroSchema = z
  .object({
    /** Small line above the title. */
    eyebrow: z.string().min(1).optional(),
    /** Replaces the eyebrow for a signed-in visitor; "{name}" is their first name. */
    greeting: z.string().min(1).optional(),
    title: z.string().min(1),
    /** Words of the title drawn in gold with a brush stroke under them; must appear in `title`. */
    titleHighlight: z.string().min(1).optional(),
    subtitle: z.string().min(1),
    primaryCta: ctaSchema,
    secondaryCta: ctaSchema.optional(),
    /** Up to four trust facts as a figure and a label ("10+" / "years of practice"). Real facts only. */
    stats: z
      .array(z.object({ value: z.string().min(1), label: z.string().min(1) }))
      .max(4)
      .default([]),
    /** Phones only: a row of the twelve rashis under the buttons, each opening today's Rashifal (shown while Rashifal is on). */
    rashis: z
      .object({
        /** "Today's Rashifal". */
        title: z.string().min(1),
        /** "Tap your rashi". */
        hint: z.string().min(1),
        /** The last chip, to the Rashifal page. */
        more: z.string().min(1),
      })
      .optional(),
    /** The Quick Kundli card beside the headline (shown while the Kundli tool is on). */
    quickKundli: z
      .object({
        title: z.string().min(1),
        text: z.string().min(1).optional(),
        submit: z.string().min(1),
        /** Privacy line under the button. */
        note: z.string().min(1),
        /** Up to two short facts floating beside the card on wider screens. */
        badges: z.array(z.string().min(1)).max(2).default([]),
      })
      .optional(),
    /** The "Get the app" strip under the stats (hidden in the installed app). The button and its steps use `ui.json` → `app`. */
    app: z
      .object({
        title: z.string().min(1),
        /** On phones and tablets. */
        text: z.string().min(1),
        /** On computers (a mouse or trackpad); `text` when left out. */
        textComputer: z.string().min(1).optional(),
      })
      .optional(),
  })
  .refine((hero) => !hero.titleHighlight || hero.title.includes(hero.titleHighlight), {
    message: "titleHighlight must be part of title",
    path: ["titleHighlight"],
  });

export type HeroContent = z.infer<typeof heroSchema>;

/** Visual variants of the hero; the first is the default. */
export const heroVariants = ["default"] as const;
