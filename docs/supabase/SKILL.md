---
name: vidhilikhit-supabase
description: Supabase usage in Vidhilikhit — project details, planned schema and row-level security, auth (email code + Google), storage and cron schedules. Use before changing the database, auth or storage.
---

# Supabase — partly in place

- Project `vidhilikhit`, ref `jvafbdaadvygldiergic`, region Mumbai (`ap-south-1`), free plan.
- In place: `supabase/config.toml`, the `api` Edge Function (docs/backend/SKILL.md), secret `ALLOWED_ORIGINS`.
- Keys: the **publishable** key is public (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`); the **secret** key and database password are never committed or shared.
- `npx supabase link --project-ref jvafbdaadvygldiergic` is run by the owner (asks for the database password) before the first migration.

## Planned (Phase 3)

- Schema and RLS: docs/PLAN.md §14. Clients see only their rows; admin emails see everything; public reads published content, active services, approved reviews.
- Auth: email one-time code + Continue with Google. Custom SMTP via Resend (Supabase's built-in email only reaches team members).
- Guest bookings attach to an account by email on sign-up.
- `pg_cron` + `pg_net` call `POST /api/cron/<job>`; plus a daily keep-alive so the free project never pauses.

Fill this skill in when Phase 3 starts.
