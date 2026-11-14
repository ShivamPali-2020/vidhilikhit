---
name: vidhilikhit-section-legal
description: The legal section for policy pages - last-updated date, sticky contents list and numbered sections.
---

# Legal (`legal`)

Files: `src/components/section/legal/`. Used by `/privacy/`, `/terms/`, `/refund-policy/`, `/disclaimer/` (layout `src/config/pages/legal.config.ts`).

## Content

`updated` (`YYYY-MM-DD`), `updatedLabel`, `contentsLabel`, `intro?`, `sections: { heading, paragraphs[], list[] }[]`.

A test checks every language has the same number of sections. Change `updated` whenever the text changes.

## Status

The policy texts are **drafts** written from the agreed decisions (auto-decline 2 h before an unconfirmed slot → full refund; manual refunds). The cancellation terms (24 h full refund, 50% inside 24 h, no refund for no-shows), the jurisdiction (Yavatmal district) and the data-retention wording need Siddhesh's approval before launch.
