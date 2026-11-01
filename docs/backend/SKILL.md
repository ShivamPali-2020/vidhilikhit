---
name: vidhilikhit-backend
description: The Vidhilikhit backend — one portable Hono app running as the Supabase Edge Function `api`, its portability rules, how to add a route, test it in Node, deploy it, and how to migrate it to Node.js or Next.js later.
---

# Backend

One Hono app, deployed as the Supabase Edge Function **`api`**.
Live: `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api` (try `/health`).

## Files

```
supabase/functions/
  api/index.ts      Deno entry — the ONLY Deno-specific file: Deno.serve(app.fetch)
  api/deno.json     import map: bare specifiers → npm: packages (hono, hono/cors, …)
  _shared/app.ts    createApp(env, fetch?, now?): the Hono app, all routes under /api
  _shared/account.ts  routes for signed-in visitors (POST /api/account/welcome)
  _shared/bookings.ts  public booking routes (availability, order, verify, status, cancel)
  _shared/owner.ts  /admin/* (confirm, reschedule, times, decline, Google connect) and GET /google/callback
  _shared/publish.ts  /content/publish: the dashboard's drafts go live, then Cloudflare's deploy hook rebuilds the site
  _shared/content.ts  what's live in the content store: consultations (published prices, hidden ones) and their names
  _shared/jobs.ts   POST /webhooks/razorpay and POST /cron/sweep
  _shared/booking-service.ts  what a booking goes through (shared by the routes above)
  _shared/supabase.ts  REST access with the secret key; who a token belongs to; is_admin()
  _shared/razorpay.ts  orders (manual capture), capture, refunds, signature checks
  _shared/google.ts  OAuth connect (state signed), busy times, events with Meet links
  _shared/crypto.ts  HMAC, constant-time compare, AES-GCM (Web Crypto only)
  _shared/http.ts   Fetch type, error body, bearer token, UUID check
  _shared/emails/   emails as code: brand.ts (theme colours, escaping), welcome-*.ts, booking-copy.ts + booking-emails.ts (en/hi/mr)
  _shared/env.ts    readEnv(source, runtime): typed settings from raw env vars
  _shared/*.test.ts Vitest tests — run the app in Node; test-fakes.ts stands in for Supabase, Razorpay, Google, Resend and the deploy hook
supabase/config.toml  [functions.api] verify_jwt = false (routes check auth themselves)
```

Shared code comes straight from `src/` by relative path; the Supabase bundler includes it:
- types: `src/types/api.ts`, `database.ts`, `booking.ts`, `service.ts`;
- config: `src/config/services.config.ts`, `booking.config.ts`;
- the booking rules: `src/lib/booking-rules/`;
- the content store's merge rules: `src/lib/catalog/service-overrides.ts`, `src/lib/content/patch.ts`;
- consultation names: `src/content/<lang>/services.json`, imported `with { type: "json" }`.

Prices, lengths, visibility and names come from the content store's **published** documents (`services`, `services:<lang>`, `content.ts`) laid over those files, so the backend charges what the website shows after a publish (drafts never count) and refuses hidden consultations. If the store can't be read, the files apply. The welcome email uses the published WhatsApp number (`site`).

Those files must import only by relative path with `.ts` (no `@/`); Deno can't resolve the alias. Check with `deno check --config supabase/functions/api/deno.json supabase/functions/api/index.ts` (Deno isn't required day to day; `npx deno@2` works).

## Portability rules (so it can move to Node.js / Next.js)

1. Only web-standard APIs in `_shared/`: `fetch`, `Request`/`Response`, `URL`, `crypto.subtle`, `TextEncoder`. No `Deno.*`, no `node:*`.
2. npm packages only, mapped in `api/deno.json` and installed in `package.json` (same version).
3. Relative imports with the `.ts` extension (Deno needs it; tsconfig allows it).
4. Settings arrive through `readEnv()`; never read the environment directly.
5. Every route has a Vitest test in Node. If `npm test` passes, the backend runs in Node.

## Add a route

1. Add the handler in `_shared/app.ts` (or a module mounted there): validate input with zod, check auth, return `c.json(body)`.
2. Put request/response types in `src/types/api.ts` (shared with the website's client `src/lib/api/client.ts`).
3. Errors use `ApiErrorBody` (`{ ok: false, error: { code, message } }`); unknown routes and thrown errors are handled centrally.
4. Add a test using `app.request("/api/…")`.
5. If a new npm package is needed: `npm i <pkg>` **and** add it to `api/deno.json`.

## Run and deploy

| Task | Command |
|---|---|
| Tests (Node) | `npm test` |
| Run locally (Deno, needs Docker) | `npm run functions:serve` |
| Deploy | `npm run functions:deploy` (bundled server-side, no Docker) |
| Set a secret | `npx supabase secrets set NAME=value --project-ref jvafbdaadvygldiergic` |

Secrets in use:
- `ALLOWED_ORIGINS`: comma-separated browser origins allowed by CORS (the website and local dev); also the only places the Google connect step may return to.
- `BREVO_API_KEY`: Brevo API key. When set, every email goes through Brevo (`emails/send.ts`), from a sender on `vidhilikhit.in`.
- `RESEND_API_KEY`: Resend key with sending access, used only while there is no Brevo key (its test sender reaches only the account's own email). With neither key, emails are off: the welcome route answers 503, and bookings work without emails.
- `SITE_URL`: the website, for links and images in emails.
- `EMAIL_FROM`: the sender, `Vidhilikhit <no-reply@vidhilikhit.in>` with Brevo (it must be a verified sender there); without it, Resend's test sender.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`: test keys until launch (booking routes answer 503 without them).
- `RAZORPAY_WEBHOOK_SECRET`: checks the webhook's signature.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: the calendar's OAuth client (its own Google Cloud project, "Vidhilikhit Calendar"; redirect URI `…/functions/v1/api/google/callback`).
- `GOOGLE_TOKEN_KEY`: 32 random bytes, base64. It encrypts the saved refresh token (AES-GCM) and signs the connect `state`. Changing it means connecting Google again.
- `CRON_SECRET`: the sweep's header. The same value is in the database vault as `cron_secret`.
- `DEPLOY_HOOK_URL`: Cloudflare's deploy hook for the website (Workers & Pages → vidhilikhit → Settings → Builds → Deploy Hooks, branch `master`). Publishing in the dashboard POSTs to it. Anyone with the URL can start builds, so treat it as a secret. Without it, publishing still makes the drafts live for the backend, and the dashboard says the site can't rebuild by itself.
- Provided by Supabase itself: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` (JSON; `default` is used). The secret key never leaves the backend.

Never commit secrets; never put them in `NEXT_PUBLIC_*`.

## Routes

| Route | Who | What |
|---|---|---|
| `GET /api/health` | anyone | Is the backend up |
| `POST /api/account/welcome` | signed-in visitor (`Authorization: Bearer <access token>`) | Sends the welcome email once per account (`docs/supabase/SKILL.md` → Welcome email). Acts with the visitor's own session; tests stand in for Supabase and Resend through the `fetch` passed to `createApp` |
| `GET /api/bookings/availability?service=<slug>` | anyone | Open times to the end of the booking window (rules: `booking.config.ts` with the dashboard's saved `availability` laid over it − confirmed sessions with their gap − `time_off` − Google busy times) |
| `POST /api/bookings/order` | anyone (signed in: the booking joins the account) | Validates (zod), re-checks the time, holds it 10 min, creates the Razorpay order (manual capture, the published price) |
| `POST /api/bookings/verify` | anyone | Checkout's result; signature checked; booking → awaiting approval, emails client + owners |
| `GET /api/bookings/:id` | anyone with the id | The status page's view (no contact details) |
| `POST /api/bookings/:id/cancel` | the booking's own account | Releases a held payment or refunds a charged one under the policy |
| `POST /api/admin/bookings/:id/confirm` | owner and admins (`is_admin()`) | Capture + Google event with Meet. Optional `{ startsAt }` confirms at another open time; a time already confirmed for someone else is refused (`time_taken`) before charging |
| `POST /api/admin/bookings/:id/reschedule` | owner and admins | `{ startsAt }`: moves a confirmed session to another open time, moves its calendar event, emails the client |
| `GET /api/admin/bookings/:id/times` | owner and admins | Open times the booking can move to (no minimum notice; its own time and calendar event don't count) |
| `POST /api/admin/bookings/:id/decline` | owner and admins | Decline a request (note), or cancel-and-refund a confirmed session |
| `POST /api/bookings/:id/details` | the signed-in client (their own booking) | `{ details, phone }` until the session starts (`awaiting_approval` or `confirmed`): saves them, records `details_changed`, emails the team (`ownerDetailsChangedEmail`). Unchanged: nothing happens. `cannot_edit` after the start, `missing_details` when the consultation's form needs more |
| `POST /api/admin/bookings/:id/meet` | owner and admins | A meeting link for a confirmed session still to come that has none: without a body, a Google Calendar event with a Meet (`not_connected` when Google isn't); `{ url }` takes a pasted Google Meet link (`bad_meet_link` otherwise). Emails the client the link and records `meet_added` |
| `POST /api/admin/bookings/:id/notes/share` | owner and admins | `{ files }`: emails the client (in their language) that Siddhesh's notes from the session are in their account, and records `shared_at`; needs a note or a file |
| `GET /api/admin/google`, `POST /api/admin/google/connect` / `disconnect` | owner and admins | The calendar connection; connect returns Google's consent URL |
| `GET /api/content/publish` | owner and admins | Whether a deploy hook is set |
| `POST /api/content/publish` | owner and admins | Every saved draft goes live (`publish_content()`, logged in `content_publishes`), then the deploy hook rebuilds the site: `{ publishedAt, keys, build: "started" \| "not_configured" \| "failed" }` |
| `GET /api/google/callback` | Google (signed `state`) | Saves the connection (encrypted) and returns to the account page with `?google=…` |
| `POST /api/webhooks/razorpay` | Razorpay (signature) | Payment authorised / captured / failed, refunds settling |
| `POST /api/cron/sweep` | `pg_cron` (`x-cron-secret`) | Unpaid orders, overdue confirmations, finished sessions, reminder and review request emails; keeps the project awake |

Booking errors are thrown as `BookingProblem(status, code, message)` and turned into `ApiErrorBody` centrally (`app.onError`). Details: `docs/booking-payments/SKILL.md`.

Emails are built in code (tables and inline styles, `color-scheme: light`), take colours from `src/config/theme.config.ts`, and are sent through Resend's HTTP API with an idempotency key (Edge Functions can't use SMTP ports). Preview one by rendering it to a file and opening it in a browser.

## Migrating later

| To | Do |
|---|---|
| Next.js | `src/app/api/[[...route]]/route.ts` mounting `createApp(readEnv(process.env, "next"))` with Hono's Next.js adapter (requires dropping `output: "export"`) |
| Node.js | `serve({ fetch: createApp(readEnv(process.env, "node")).fetch })` with `@hono/node-server` |
| Both | Update `NEXT_PUBLIC_API_URL`, the Razorpay webhook URL, the Google OAuth redirect and `pg_cron` targets; copy secrets |
