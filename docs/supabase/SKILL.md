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
| `supabase/migrations/*.sql` | The schema, in order. `20261026120000_accounts.sql` = Phase 3; `20261027090000_profile_gender_welcome.sql` = gender + the welcome email; `20261031100000_bookings_payments.sql` = Phase 4 (payments, refunds, Google connection, the sweep); `20261031150000_booking_requests.sql` = only confirmed sessions take a time, and `move_booking` can change a booking's time |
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
| `bookings` | Bookings, written only by the backend (secret key). `gap_minutes` / `busy_until` (end + gap), `confirm_by`, `calendar_event_id`. Confirmed sessions can't overlap (exclusion constraint); requests may | Reads **own** | Read all |
| `payments` | One Razorpay order per booking: `authorized` (held) → `captured` (charged) / `refunded`, `refunded_paise` | Reads payments of own bookings | Read all |
| `refunds` | Each refund (or a released hold: reason `released`) and its status | Reads refunds of own payments | Read all |
| `google_connection` | One row: the Google account whose calendar takes bookings; refresh token encrypted by the backend | — | — (backend only) |
| `booking_events` | Each booking's history (notes here are client-visible) | Reads history of own bookings | Read all |
| `saved_kundlis` | Charts a person keeps (max 100) | Full control of **own** (only `label` can be edited) | — (private) |

Functions:
- `is_admin()` / `is_owner()`: true when the signed-in person's **verified** email is in `admin_emails`.
- `my_role()`: returns `'owner' | 'admin' | 'client'`.
- `claim_my_bookings()` (see below).
- `claim_welcome()`: marks the person's profile as welcomed and returns its email, name, language and gender — once, and only after the email is proven. `release_welcome()` gives a claim from the last 10 minutes back (when the email couldn't be sent).

- Backend only (`service_role`): `move_booking(id, from[], to, kind, note, patch)` moves a booking and records it in `booking_events` in one step (nothing if it already moved; `p_patch` may also set a new `starts_at` / `ends_at`; it refuses to confirm onto another confirmed session); `expire_stale_holds()`; `complete_past_bookings()`.

Internal functions (`attach_guest_bookings`, the trigger functions) can't be called from the website.

Triggers:
- `on_auth_user_created`: creates the profile, taking the name from Google or the sign-up data and the visitor's language.
- `on_auth_user_changed`: keeps the profile email current and attaches guest bookings.
- `updated_at` on profiles, bookings, payments and refunds.
- `bookings_set_busy_until`: `busy_until` = `ends_at` + `gap_minutes`.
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

Sent once per account, right after the first sign-in (`POST /api/account/welcome`, `docs/backend/SKILL.md`). The website calls it with the visitor's session; the backend checks the session with Supabase Auth, claims the welcome (`claim_welcome()`), and sends the email through Brevo's API (or Resend's, while there's no Brevo key) in the person's language (`supabase/functions/_shared/emails/`). If the service refuses, the claim is given back and the next visit tries again. The backend never needs the secret key for this.

### Scheduled sweep (pg_cron)

The bookings migration enables `pg_cron` and `pg_net` and schedules **`booking-sweep`** every 5 minutes: a `POST` to `…/functions/v1/api/cron/sweep` with the header `x-cron-secret` read from the vault (`vault.decrypted_secrets`, name `cron_secret`). The backend compares it with its `CRON_SECRET`. The sweep frees lapsed holds, declines bookings past `confirm_by`, completes finished sessions, and keeps the free project from pausing. The test database has no pg_cron, so the block skips itself there. Check runs in Dashboard → Integrations → Cron (or `select * from cron.job_run_details order by start_time desc limit 5;`).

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
3. **SMTP via Brevo** (sign-in emails) (Authentication → Emails → SMTP Settings). Do this before the templates: since June 2026, free projects on Supabase's built-in email can't edit templates, and the built-in email reaches only project members, at 2 emails an hour.
   - Brevo (free, 300 emails a day) sends from `vidhilikhit.in`. It is verified with TXT and CNAME records, which Wix DNS accepts. Resend needs an MX record on `send.vidhilikhit.in`, which Wix DNS can't hold, and its test sender reaches only the account's own email.
   - In Brevo: authenticate the domain `vidhilikhit.in` (Senders, domains & dedicated IPs → Domains; add the TXT and two DKIM CNAME records it shows, plus its DMARC TXT, in Wix → Domains → Manage DNS records). Then add the sender `Vidhilikhit <no-reply@vidhilikhit.in>`. Under SMTP & API, generate an SMTP key (for Supabase) and an API key (for the backend).
   - SMTP settings: host `smtp-relay.brevo.com`, port `587`, username = the SMTP login shown on Brevo's SMTP page (`…@smtp-brevo.com`), password = the SMTP key, sender `no-reply@vidhilikhit.in`, sender name `Vidhilikhit`, minimum interval 60 s (the page's resend timer).
   - Then Authentication → Rate Limits → emails per hour: 60.
   - **Until the domain's DNS can be changed** (vidhilikhit.in is in Siddhesh's Wix account): use a Gmail address made for the site. Its 2-Step Verification must be on, so it can have an App Password. SMTP: host `smtp.gmail.com`, port `465`, username and sender = that Gmail, password = its App Password (about 500 emails a day). A Yahoo address works the same way (host `smtp.mail.yahoo.com`, port `465`, a Yahoo app password), though Gmail is the steadier choice. If the mailbox offers no app password (new Yahoo accounts often don't), use Brevo's relay instead: the SMTP settings above, with that address as the sender (verified in Brevo). For the backend, verify the same address as a sender in Brevo (Brevo emails it a code; no DNS needed) and set `EMAIL_FROM` to it. Brevo can't authenticate free addresses (gmail.com, yahoo.com), so it sends them from its own domain instead (something like `…@….brevosend.com`). The name "Vidhilikhit" stays the same. Later, once Siddhesh adds the DNS records, switch to `no-reply@vidhilikhit.in` by changing the settings only.
4. **Email templates** (Authentication → Emails → Templates): paste `supabase/templates/sign-in-code.html` (everything below its comment) into **Magic Link** and **Confirm signup**, with the subject from the file's comment. A first-time visitor gets Confirm signup. Its images load from the website (`public/email/`), so they show once the site is deployed.
5. **Google** (Google Cloud Console, free):
   - OAuth consent screen: External; app name "Vidhilikhit"; scopes `email`, `profile`, `openid`.
   - Credentials → OAuth client ID (Web):
     - JavaScript origins: the site and `http://localhost:3000`.
     - Redirect URI: `https://jvafbdaadvygldiergic.supabase.co/auth/v1/callback`.
   - Paste the client ID and secret into Authentication → Providers → Google.
   - Publish the consent screen; in "Testing" only listed test users can sign in.
6. **First owner:** the SQL above.
7. **Backend emails** (welcome and booking emails): in Dashboard → Edge Functions → Secrets, set `BREVO_API_KEY` (the Brevo API key), `EMAIL_FROM` = `Vidhilikhit <no-reply@vidhilikhit.in>` and `SITE_URL` = `https://vidhilikhit.shivampali.workers.dev`, then `npm run functions:deploy`. Without `BREVO_API_KEY` the backend falls back to `RESEND_API_KEY` (test sender only). `SITE_URL` becomes the real domain at launch. `SUPABASE_URL` and the publishable key come from Supabase automatically.

8. **Booking (Phase 4):**
   - Razorpay test keys and webhook;
   - the "Vidhilikhit Calendar" Google Cloud project;
   - the owner in `admin_emails`;
   - `cron_secret` in the vault: `select vault.create_secret('<value>', 'cron_secret');`. To change it, run `vault.update_secret` and update `CRON_SECRET` too.

   All the steps are in `docs/booking-payments/SKILL.md` and the secrets list in `docs/backend/SKILL.md`.

## Still to come

- Phase 5: content, reviews and Rashifal tables for the dashboard; services, hours and days off move from config into tables so Siddhesh can edit them.
- Storage for session attachments comes with the dashboard.
