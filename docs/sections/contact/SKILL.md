---
name: vidhilikhit-section-contact
description: The contact section - WhatsApp, call, email and address cards from site config, a business-details card (firm and astrologer), plus a message composer that opens WhatsApp or email (nothing stored).
---

# Contact (`contact`)

Files: `src/components/section/contact/` - `Contact.tsx` (server), `WhatsAppComposer.tsx` (client).

## Content

`title`, `subtitle?`, `methods.{whatsapp,call,email,visit}: { title, text, action }`, `business: { title, firmLabel, astrologerLabel }`, `form: { title, text, nameLabel, topicLabel, topics[], messageLabel, messagePlaceholder, submitLabel, emailLabel, template, note }`.

`form.template` placeholders: `{name}`, `{topic}`, `{message}`. Phone, email and address come from `site.config.ts`.

The **Business details** card under the methods shows `siteConfig.practice` (the firm, "Nakshatra Astrology") and `siteConfig.astrologer.fullName` (labelled Astrologer: "Siddhesh Sharad Joshi"). Payment gateways' website checks look for both; the footer's Contact list repeats them as its first row, and the Privacy ("Who we are") and Terms intros name them too. `src/config/site.config.test.ts` pins the exact spellings.

## Behaviour

The composer builds a WhatsApp (or `mailto:`) message in the visitor's own app - the website stores nothing. A stored contact form arrives with Supabase in Phase 3.
