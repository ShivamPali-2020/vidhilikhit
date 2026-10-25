import type { PageConfig } from "@/types";

/** Contact (`/contact/`). Content: `src/content/<lang>/contact.json`. */
export const contactPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "reach", type: "contact", enabled: true },
    { id: "faq", type: "faq", enabled: true },
  ],
} as const satisfies PageConfig;
