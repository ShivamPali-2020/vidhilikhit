---
name: vidhilikhit-section-faq
description: The FAQ section — native details/summary accordion with FAQPage structured data.
---

# FAQ (`faq`)

Files: `src/components/section/faq/`.

## Content

`eyebrow?`, `title`, `subtitle?`, `items: { question, answer }[]`, `cta?`.

## Behaviour

- Native `<details>`/`<summary>`: works without JavaScript and is fully readable by search engines and AI agents.
- Emits `FAQPage` JSON-LD from the same items (`faqJsonLd` in `src/lib/seo/json-ld.ts`), so the structured data always matches the page.
- Heading column is sticky on desktop.
