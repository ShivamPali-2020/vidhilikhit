---
name: vidhilikhit-dashboard
description: Planned admin dashboard for Siddhesh at /dashboard — modules, access control, live preview of content edits and publish-by-rebuild. Use before building dashboard features.
---

# Dashboard — planned (Phase 5)

Not built yet. Design: docs/PLAN.md §10.

- Route `/dashboard` (English UI, its own root layout), loads in the browser; data via Supabase RLS + backend admin routes.
- Modules: Home, Bookings, Availability, Services, Clients, Payments, Reviews, Rashifal, Site content, Access, Settings.
- Site content editor: forms generated from each section's zod schema; side-by-side **live preview** renders the real section components (`SectionRenderer`) with the draft; **Publish** triggers a Cloudflare rebuild (~2 min).
- Access: Siddhesh (owner) adds/removes allowed emails; only the owner manages access.

Fill this skill in when Phase 5 starts.
