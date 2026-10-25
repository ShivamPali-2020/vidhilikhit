import { z } from "zod";
import { hrefSchema } from "@/lib/content/schema-primitives";

/** The free tools a tile can show (each has its own drawing). */
export const toolKeys = ["kundli", "kundliMatching", "manglik", "panchang", "horoscope"] as const;

/** Content of the free-tools bento grid. */
export const toolkitSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** Small label on every tile, e.g. "Free · PDF". */
  badge: z.string().min(1),
  tiles: z
    .array(
      z.object({
        tool: z.enum(toolKeys),
        title: z.string().min(1),
        text: z.string().min(1),
        href: hrefSchema,
      }),
    )
    .min(1)
    .max(5),
});

export type ToolkitContent = z.infer<typeof toolkitSchema>;
export type ToolKey = (typeof toolKeys)[number];

export const toolkitVariants = ["default"] as const;
