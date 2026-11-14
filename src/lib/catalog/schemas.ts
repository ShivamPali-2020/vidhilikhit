import { z } from "zod";

/**
 * Schemas for the catalog files. They validate the seed JSON at build time and,
 * in Phase 5, shape the forms in Siddhesh's dashboard.
 */

/** Text of one consultation in one language (`services.json` → `items.<slug>`). */
export const serviceTextSchema = z.object({
  name: z.string().min(1),
  /** One or two sentences for cards and search results. */
  summary: z.string().min(1).max(200),
  /** Paragraphs on the consultation's own page. */
  description: z.array(z.string().min(1)).min(1),
  /** "What you get" checklist. */
  includes: z.array(z.string().min(1)).min(1),
  /** What the client should have ready (birth details, questions, floor plan…). */
  keepReady: z.array(z.string().min(1)).min(1),
});

/**
 * A combo's words: a name, a short description and what's included. Combos
 * have no page of their own, so no paragraphs or "Keep ready".
 */
export const comboTextSchema = serviceTextSchema.extend({
  description: z.array(z.string().min(1)).max(0),
  keepReady: z.array(z.string().min(1)).max(0),
});

/** One `src/content/<lang>/services.json` file. */
export const servicesCatalogSchema = z.object({
  /** Filter chip labels; every category plus "all" is required. */
  categories: z.object({
    all: z.string().min(1),
    life: z.string().min(1),
    career: z.string().min(1),
    love: z.string().min(1),
    marriage: z.string().min(1),
    wealth: z.string().min(1),
    home: z.string().min(1),
    quick: z.string().min(1),
  }),
  // Combos (added in the dashboard) have no paragraphs or "Keep ready".
  items: z.record(z.string(), z.union([serviceTextSchema, comboTextSchema])),
});

/** Text of one remedy in one language (`remedies.json` → `items.<id>`). */
export const remedyTextSchema = z.object({
  name: z.string().min(1),
  /** Short line on the front of the card. */
  tagline: z.string().min(1).max(90),
  description: z.string().min(1),
  /** Concrete forms the remedy takes. */
  practices: z.array(z.string().min(1)).min(1).max(5),
});

/** One `src/content/<lang>/remedies.json` file. */
export const remediesCatalogSchema = z.object({
  items: z.record(z.string(), remedyTextSchema),
});

/** One client review, in the words (and language) the client wrote it. */
export const reviewSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    text: z.string().min(1),
    /** Language the review is written in, so screen readers pronounce it correctly. */
    lang: z.enum(["en", "hi", "mr"]),
    /** Slug of the consultation reviewed, when known. */
    service: z.string().min(1).optional(),
    /** Town or city, when the client agreed to show it. */
    place: z.string().min(1).optional(),
    /** Legacy single highlight; folded into `highlights`. */
    highlight: z.string().min(1).optional(),
    /** Phrases from `text`, each copied exactly, shown with a gold highlighter. Never reword the review. */
    highlights: z.array(z.string().min(1)).max(6).optional(),
    /** The client gave a booking reference that matched a real booking (from the dashboard's reviews). */
    booked: z.boolean().optional(),
    /** The reviewer's social account, when they agreed to show it with their review. */
    social: z
      .object({ network: z.enum(["instagram", "facebook", "youtube", "x", "linkedin"]), handle: z.string().regex(/^[A-Za-z0-9._-]{1,60}$/) })
      .optional(),
    /**
     * Placeholder text to preview the layout until real reviews arrive: shown
     * with a "Sample" badge on preview builds and left out of production builds.
     */
    sample: z.boolean().optional(),
  })
  // One `highlight` or a `highlights` list both become `highlights`.
  .transform(({ highlight, highlights, ...rest }) => ({ ...rest, highlights: highlights ?? (highlight ? [highlight] : []) }))
  .refine((review) => review.highlights.every((phrase) => review.text.includes(phrase)), {
    message: "each highlight must be copied exactly from text",
    path: ["highlights"],
  });

/** `src/content/reviews.json`, the seed until reviews are approved in the dashboard. */
export const reviewsFileSchema = z.object({ reviews: z.array(reviewSchema) });

export type ServiceText = z.infer<typeof serviceTextSchema>;
export type ServicesCatalog = z.infer<typeof servicesCatalogSchema>;
export type RemedyText = z.infer<typeof remedyTextSchema>;
export type Review = z.infer<typeof reviewSchema>;
