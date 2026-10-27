---
name: vidhilikhit-supabase
description: Supabase in Vidhilikhit — project details, the schema and row-level security (profiles, admin emails, bookings, saved kundlis), sign-in (email code + Google), roles, guest bookings joining accounts, migrations and their tests, and the dashboard settings. Use before changing the database, auth or storage.
---

# Supabase

- Project `vidhilikhit`, ref `jvafbdaadvygldiergic`, region Mumbai (`ap-south-1`), free plan.
- Keys: the **publishable** key is public (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`); the **secret** key, database password and access token are never committed, pasted into chat or put in `NEXT_PUBLIC_*`.
- Also here: the `api` Edge Function (`docs/backend/SKILL.md`) and the secret `ALLOWED_ORIGINS`.

## Files

| Path | What |
|---|---|
| `supabase/migrations/*.sql` | The schema, in order. `20261026120000_accounts.sql` = Phase 3; `20261027090000_profile_gender_welcome.sql` = gender + the welcome email |
| `supabase/tests/` | `harness.ts` (PGlite shaped like Supabase) + a test file per migration, run by `npm test` |
| `supabase/templates/sign-in-code.html` | The sign-in email (en + hi + mr): the code, and a Sign in button |
| `supabase/config.toml` | Local settings (auth URLs, code length, templates); the hosted project is set in the dashboard |
| `src/lib/supabase/client.ts` | `getSupabase()`: the browser client, loaded on first use |
| `src/lib/account/` | `auth.ts` (sign in/out), `account-data.ts` (profile, bookings, saved kundlis), `birth-json.ts` |
| `src/lib/account/me.ts`, `src/hooks/use-me.ts` | The device's note about who is signed in, for personal touches (`docs/sections/account/SKILL.md`) |
| `src/lib/account/welcome.ts` | Asks the backend for the welcome email after signing in |
| `src/hooks/use-session.ts` | Sign-in state, kept current |
| `src/types/database.ts` | Typed tables for supabase-js (hand-written; can be regenerated, see the file) |

## Schema and row-level security

Row-level security is on for every table. Signed-out visitors (`anon`) get no access at all. Every function sets `search_path = ''`.

| Table | Holds | Signed-in person | Admins |
|---|---|---|---|
| `profiles` | One per account: email, name, phone, locale, own birth details, gender, `welcomed_at` | Reads and edits **own** row; only `full_name`, `phone`, `locale`, `birth_details` and `gender` can change | Read all |
| `admin_emails` | Emails allowed into the dashboard; `is_owner` for Siddhesh | — | Read; only the **owner** adds or removes non-owner admins |
| `bookings` | Bookings (written by the backend with the secret key from Phase 4) | Reads **own** | Read all |
| `booking_events` | Each booking's history (notes here are client-visible) | Reads history of own bookings | Read all |
| `saved_kundlis` | Charts a person keeps (max 100) | Full control of **own** (only `label` can be edited) | — (private) |

Functions:
- `is_admin()` / `is_owner()`: true when the signed-in person's **verified** email is in `admin_emails`.
- `my_role()`: returns `'owner' | 'admin' | 'client'`.
- `claim_my_bookings()` (see below).
- `claim_welcome()`: marks the person's profile as welcomed and returns its email, name, language and gender — once, and only after the email is proven. `release_welcome()` gives a claim from the last 10 minutes back (when the email couldn't be sent).

Internal functions (`attach_guest_bookings`, the trigger functions) can't be called from the website.

Triggers:
- `on_auth_user_created`: creates the profile, taking the name from Google or the sign-up data and the visitor's language.
- `on_auth_user_changed`: keeps the profile email current and attaches guest bookings.
- `updated_at` on profiles and bookings.
- `saved_kundlis_limit`: stops at 100 saved kundlis per person.

### Guest bookings join the account

A guest booking keeps `user_id` empty, with the `contact_email` the guest typed. It joins an account **only after that email is proven**:
- by the trigger, when an account becomes verified (Google sign-up, or the first sign-in code used);
- by `claim_my_bookings()`, which the account page calls on every load, for bookings made later as a guest.

A booking that already belongs to an account is never moved.

### Roles

- Siddhesh is the owner. He, and anyone he adds, count as admins once they sign in with that email.
- For now, admins land on the account page with a note. The dashboard (Phase 5) will check `my_role()`.
- Security is in the database, not the UI. The backend's admin routes (Phase 4/5) check the same table.
- **First owner** (run once in Dashboard → SQL Editor, with his real address):
  `insert into public.admin_emails (email, is_owner) values ('his-email@example.com', true);`
  Never commit real emails into migrations.

### Welcome email

Sent once per account, right after the first sign-in (`POST /api/account/welcome`, `docs/backend/SKILL.md`). The website calls it with the visitor's session; the backend checks the session with Supabase Auth, claims the welcome (`claim_welcome()`), and sends the email through Resend's HTTP API in the person's language (`supabase/functions/_shared/emails/`). If Resend refuses, the claim is given back and the next visit tries again. The backend never needs the secret key for this.

## Sign-in (website)

The `/account/` page shows the sign-in card when signed out and the account when signed in (`docs/sections/account/SKILL.md`).
- **Email code:** `signInWithOtp({ email, options: { shouldCreateUser: true, data: { locale }, emailRedirectTo } })` emails a 6-digit code (`{{ .Token }}`). The page checks it with `verifyOtp({ type: "email" })`. No password, and it works across devices. The code length must stay **6**, which the page expects (`CODE_LENGTH`).
- **Sign in button in the email:** `{{ .RedirectTo }}#token_hash={{ .TokenHash }}`. `emailRedirectTo` is the account page the code was asked from (with `?next=`); it must match the Redirect URLs, or Supabase uses the Site URL instead. The page calls `verifyOtp({ token_hash, type: "email" })`.
- **No copy button in the email:** email apps strip scripts, so it couldn't copy. One tap selects the whole code (`user-select: all`), Gmail shows its own "Copy code", iPhones and Macs suggest the code above the keyboard (`autocomplete="one-time-code"`), and the site has "Paste code".
- **Google:** `signInWithOAuth({ provider: "google" })` returns to `/<lang>/account/` and keeps `?next=`. PKCE: supabase-js exchanges the `?code=` on return.
- **The session** lives in this browser's storage (`sb-<ref>-auth-token`) and refreshes itself. Signing out clears it on this device.
- **`?next=`:** after sign-in, the visitor goes to `next` (our own paths only, `safeNext`). For example, "Save to my account" on a Kundli comes straight back to that chart.

## Applying migrations

The owner runs these in their own terminal (they need the database password, which is never shared):

```
npx supabase link --project-ref jvafbdaadvygldiergic
npx supabase db push
```

Or paste the migration file into Dashboard → SQL Editor and run it once.

Before pushing, `npm test` runs every migration in PGlite and checks the policies. Add a test for every new table or policy. To find out who may see what, read `supabase/tests/accounts.test.ts`.

## Dashboard settings (hosted project)

Done once by the owner. The secrets go into the dashboard, never into code or chat.

1. **URL configuration** (Authentication → URL Configuration):
   - Site URL `https://vidhilikhit.shivampali.workers.dev`.
   - Redirect URLs `https://vidhilikhit.shivampali.workers.dev/**` and `http://localhost:3000/**`. Add the real domain at launch.
2. **Email code** (Authentication → Sign In / Providers → Email):
   - Email provider on.
   - Email OTP length **6**, expiry 600 s.
3. **SMTP via Resend** (for sign-in emails) (Authentication → Emails → SMTP Settings). Do this before the templates: since June 2026, free projects on Supabase's built-in email can't edit templates. The built-in email also reaches only project members, at 2 emails an hour.
   - Resend account (free) → API key with sending access.
   - SMTP settings: host `smtp.resend.com`, port `465`, user `resend`, password = that API key, sender name `Vidhilikhit`, minimum interval 60 s (the page's resend timer).
   - Until a domain is verified, the sender is `onboarding@resend.dev` and Resend delivers **only to the Resend account's own email**.
   - To reach clients, verify `vidhilikhit.in` in Resend, then use `no-reply@vidhilikhit.in`. Resend needs an MX record on `send.vidhilikhit.in`, and **Wix DNS doesn't allow MX records on subdomains**. So this waits for the launch domain decision (`docs/PLAN.md` risks). If clients need codes sooner, Brevo's free SMTP verifies with TXT/CNAME records only, which Wix accepts.
   - Then set Authentication → Rate Limits → emails per hour to 30 (Resend free: 100 a day).
4. **Email templates** (Authentication → Emails → Templates): paste `supabase/templates/sign-in-code.html` (everything below its comment) into **Magic Link** and **Confirm signup**, with the subject from the file's comment. A first-time visitor gets Confirm signup. Its images load from the website (`public/email/`), so they show once the site is deployed.
5. **Google** (Google Cloud Console, free):
   - OAuth consent screen: External; app name "Vidhilikhit"; scopes `email`, `profile`, `openid`.
   - Credentials → OAuth client ID (Web):
     - JavaScript origins: the site and `http://localhost:3000`.
     - Redirect URI: `https://jvafbdaadvygldiergic.supabase.co/auth/v1/callback`.
   - Paste the client ID and secret into Authentication → Providers → Google.
   - Publish the consent screen; in "Testing" only listed test users can sign in.
6. **First owner:** the SQL above.
7. **Welcome email** (backend secrets, then deploy the function):
   ```
   npx supabase secrets set RESEND_API_KEY=<a Resend key with sending access> SITE_URL=https://vidhilikhit.shivampali.workers.dev --project-ref jvafbdaadvygldiergic
   npm run functions:deploy
   ```
   Optional `EMAIL_FROM` (default `Vidhilikhit <onboarding@resend.dev>`; set `Vidhilikhit <no-reply@vidhilikhit.in>` once the domain is verified). `SITE_URL` becomes the real domain at launch. `SUPABASE_URL` and the publishable key come from Supabase automatically.

## Still to come

- `pg_cron` + `pg_net` calling `POST /api/cron/<job>`, plus a daily keep-alive, arrive with the backend jobs in Phase 4. Meanwhile, a free project pauses after about a week with no activity; restart it from the dashboard.
- Phase 4: services, availability, payments and refunds tables; the backend writes bookings.
- Phase 5: content, reviews and Rashifal tables for the dashboard.
- Storage for session attachments comes with the dashboard.
