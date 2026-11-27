import { z } from "zod";

const methodSchema = z.object({
  title: z.string().min(1),
  text: z.string().min(1),
  action: z.string().min(1),
});

/**
 * Content of the contact section. Phone, WhatsApp, email, address, the firm's
 * name and its astrologer come from `site.config.ts`; only the words live here.
 */
export const contactSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  methods: z.object({
    whatsapp: methodSchema,
    call: methodSchema,
    email: methodSchema,
    visit: methodSchema,
  }),
  /** The card naming the firm and its astrologer (both from `site.config.ts`). */
  business: z.object({
    title: z.string().min(1),
    firmLabel: z.string().min(1),
    astrologerLabel: z.string().min(1),
  }),
  /** Composer that turns the visitor's message into a WhatsApp chat (no data is stored). */
  form: z.object({
    title: z.string().min(1),
    text: z.string().min(1),
    nameLabel: z.string().min(1),
    topicLabel: z.string().min(1),
    topics: z.array(z.string().min(1)).min(1),
    messageLabel: z.string().min(1),
    messagePlaceholder: z.string().min(1),
    submitLabel: z.string().min(1),
    emailLabel: z.string().min(1),
    /** Message sent; placeholders: {name}, {topic}, {message}. */
    template: z.string().min(1),
    note: z.string().min(1),
  }),
});

export type ContactContent = z.infer<typeof contactSchema>;

/** Visual variants; the first is the default. */
export const contactVariants = ["default"] as const;
