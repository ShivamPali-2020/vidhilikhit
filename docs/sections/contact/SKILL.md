---
name: vidhilikhit-section-contact
description: The contact section - WhatsApp, call, email and address cards from site config, plus a message composer that opens WhatsApp or email (nothing stored).
---

# Contact (`contact`)

Files: `src/components/section/contact/` - `Contact.tsx` (server), `WhatsAppComposer.tsx` (client).

## Content

`title`, `subtitle?`, `methods.{whatsapp,call,email,visit}: { title, text, action }`, `form: { title, text, nameLabel, topicLabel, topics[], messageLabel, messagePlaceholder, submitLabel, emailLabel, template, note }`.

`form.template` placeholders: `{name}`, `{topic}`, `{message}`. Phone, email and address come from `site.config.ts`.

## Behaviour

The composer builds a WhatsApp (or `mailto:`) message in the visitor's own app - the website stores nothing. A stored contact form arrives with Supabase in Phase 3.
