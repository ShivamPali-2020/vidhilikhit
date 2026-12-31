---
name: vidhilikhit-backend
description: The Vidhilikhit backend - one portable Hono app running as the Supabase Edge Function `api`, its portability rules, how to add a route, test it in Node, deploy it, and how to migrate it to Node.js or Next.js later.
---

# Backend

One Hono app, deployed as the Supabase Edge Function **`api`**.
Live: `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api` (try `/health`).

## Files

```
supabase/functions/
  api/index.ts      Deno entry - the ONLY Deno-specific file: Deno.serve(app.fetch)
  api/deno.json     import map: bare specifiers → npm: packages (hono, hono/cors, …)
  _shared/app.ts    createApp(env, fetch?, now?): the Hono app, all routes under /api
  _shared/account.ts  routes for signed-in visitors (POST /api/account/welcome)
  _shared/bookings.ts  public booking routes (availability, order, verify, status, cancel)
  _shared/owner.ts  /admin/* (new booking, confirm, reschedule, times, decline, refund, client details, Google connect, the Calendar page's Google side and settings) and GET /google/callback
  _shared/publish.ts  /content/publish: the dashboard's drafts go live, then Cloudflare's deploy hook rebuilds the site
  _shared/site-refresh.ts  the sweep's daily website rebuild (00:05 IST) and IndexNow pings (docs/seo/SKILL.md → Fresh every day)
  _shared/content.ts  what's live in the content store: consultations (published prices, hidden ones) and their names
  _shared/jobs.ts   POST /webhooks/<gateway> (/webhooks/cashfree, /webhooks/razorpay, /webhooks/phonepe) and POST /cron/sweep
  _shared/health.ts  GET /health/deep for UptimeRobot: the database answers and the sweep's heartbeat is fresh
  _shared/booking-service.ts  what a booking goes through (shared by the routes above)
  _shared/supabase.ts  REST access with the secret key; Supabase Auth's admin API (createAuthAdmin: make, move, remove sign-in accounts); who a token belongs to; is_admin(), my_role() (roleOf)
  _shared/client-accounts.ts  clients live in their profile: an account made for a client the team adds or books for (no email sent), an owner's corrections (docs/supabase/SKILL.md → Profiles and the team's clients)
  _shared/payments/  the payment gateway as a plug-in: provider.ts (the contract), razorpay.ts (orders with manual capture, capture, refunds, Checkout's signature, the webhook), phonepe.ts (orders charged at once in PhonePe's iframe, its OAuth token kept while warm, refunds, its webhook checked with SHA-256 of user name:password), cashfree.ts (orders charged at once, refunds, its webhook), index.ts (which gateway: PAYMENT_PROVIDER, Cashfree by default) - docs/booking-payments/SKILL.md → Payment providers
  _shared/push/     the app's notifications: push.ts (who gets what), webpush.ts (encryption + VAPID, Web Crypto only), push-copy.ts (words), routes.ts (/push/subscribe, /push/unsubscribe) - docs/app/SKILL.md
  _shared/marketing/ email marketing: marketing.ts (subscribing from a booking, who a campaign goes to: everyone subscribed or the Loyal clients who said yes, or chosen clients or a tag's, asked or not but never anyone who unsubscribed, worked out when it sends; scheduling, batches within the daily limit, unsubscribe), marketing-email.ts (the email, from the notes editor's text), marketing-copy.ts (words around it, en/hi/mr), routes.ts (/marketing/unsubscribe, /marketing/resubscribe) - docs/dashboard/SKILL.md → Campaigns
  _shared/google.ts  OAuth connect (state signed), busy times, events with Meet links
  _shared/crypto.ts  HMAC, constant-time compare, AES-GCM (Web Crypto only)
  _shared/http.ts   Fetch type, error body, bearer token, UUID check
  _shared/emails/   emails as code: brand.ts (theme colours, escaping), welcome-*.ts, booking-copy.ts + booking-emails.ts (en/hi/mr); links to the website in emails to clients carry utm_source=email and which email it is (docs/dashboard/insights-tracking.md)
  _shared/env.ts    readEnv(source, runtime): typed settings from raw env vars
  _shared/*.test.ts Vitest tests - run the app in Node; test-fakes.ts stands in for Supabase (with Auth's admin API), Razorpay, Cashfree, PhonePe, Google, Resend, the deploy hook, the website's `build-info.json` / `sitemap.xml` (`settings.siteFiles`) and IndexNow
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
6. `db.select` returns at most 1,000 rows (Supabase's API limit). For a list that could be longer, use `db.selectAll` (it reads 1,000 at a time and needs an `order`). Better still, ask the database for the answer (`db.rpc`): a count, or one array of emails. See `docs/supabase/SKILL.md` → Lists at scale. Campaigns get their audience from `campaign_audience_emails` and their counts from `campaign_send_counts`. Offers get their uses from `offer_use_counts` and Loyal from `client_is_loyal`, asked for one client only. A campaign's recipients are added 1,000 per request.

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
| Deploy (test) | `npm run functions:deploy` (bundled server-side, no Docker) |
| Deploy (production) | the release pipeline (`.github/workflows/production.yml`), on every push to `production` |
| Set a secret | `npx supabase secrets set NAME=value --project-ref <ref>` (test `jvafbdaadvygldiergic`; production: its own ref). Each project has its own values |

Secrets in use:
- `ALLOWED_ORIGINS`: comma-separated browser origins allowed by CORS (the website and local dev); also the only places the Google connect step may return to.
- `BREVO_API_KEY`: Brevo API key. When set, every email goes through Brevo (`emails/send.ts`), from a sender on `vidhilikhit.in`.
- `RESEND_API_KEY`: Resend key with sending access, used only while there is no Brevo key (its test sender reaches only the account's own email). With neither key, emails are off: the welcome route answers 503, and bookings work without emails.
- `SITE_URL`: the website, for links and images in emails.
- `EMAIL_FROM`: the sender, `Vidhilikhit <no-reply@vidhilikhit.in>` with Brevo (it must be a verified sender there); without it, Resend's test sender.
- `MARKETING_FROM` (optional): the sender of marketing emails, e.g. `Siddhesh · Vidhilikhit <no-reply@vidhilikhit.in>` (a verified Brevo sender); without it, `EMAIL_FROM`.
- `MARKETING_DAILY_LIMIT` (optional, default 200): marketing emails per India day at most, so Brevo's free 300 a day leaves room for booking emails; `0` stops them.
- `PAYMENT_PROVIDER`: `cashfree` (the default), `razorpay` or `phonepe`: the gateway until an owner chooses one in Settings (`payment_settings`). Set both gateways' keys to switch freely. When no gateway has its keys (or this names an unknown one), only new online bookings are off: availability, quote and order answer 503 `not_configured`, and so does a payment link from the dashboard; everything else (the status page, the dashboard's bookings made by hand, confirming, the sweep) works. New orders also answer 503 when the chosen gateway has no keys.
- `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET` (also checks Cashfree's webhook signature), `CASHFREE_ENV` (`sandbox` or `production`).
- `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION` (PhonePe Business dashboard → Developer Settings; version `1` when unset), `PHONEPE_ENV` (`sandbox` or `production`), `PHONEPE_WEBHOOK_USERNAME`, `PHONEPE_WEBHOOK_PASSWORD` (what you typed for the webhook in PhonePe's dashboard; they check its calls).
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: keep them while any Razorpay payment is still to confirm or refund.
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`: the app's notification keys, made by `node scripts/vapid-keys.mjs` (docs/app/SKILL.md). Without them no notification is sent.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: the calendar's OAuth client (its own Google Cloud project, "Vidhilikhit Calendar"; redirect URI `…/functions/v1/api/google/callback`).
- `GOOGLE_TOKEN_KEY`: 32 random bytes, base64. It encrypts the saved refresh token (AES-GCM) and signs the connect `state`. Changing it means connecting Google again.
- `CRON_SECRET`: the sweep's header. The same value is in the database vault as `cron_secret`.
- `DEPLOY_HOOK_URL`: Cloudflare's deploy hook for the website (Workers & Pages → vidhilikhit → Settings → Builds → Deploy Hooks, branch `master`). Publishing in the dashboard POSTs to it, and so does the sweep once a day from 00:05 IST (the daily rebuild, docs/seo/SKILL.md → Fresh every day). Anyone with the URL can start builds, so treat it as a secret. Without it, publishing still makes the drafts live for the backend, and the dashboard says the site can't rebuild by itself.
- Provided by Supabase itself: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` (JSON; `default` is used). The secret key never leaves the backend.

Never commit secrets; never put them in `NEXT_PUBLIC_*`.

## Rate limits

The public payment routes are limited (`_shared/rate-limit.ts`, `RATE_LIMITS`; tests `rate-limit.test.ts`, `supabase/tests/rate-limits.test.ts`). Past a limit: `429 too_many` with `Retry-After`.

| Rule | Routes | Per booking, order or email | Per address |
|---|---|---|---|
| `order` | `POST /bookings/order`, `POST /plans/order` | 12 in 10 min (email) | 60 in 10 min |
| `checkout` | `GET /bookings/:id/checkout`, `GET /plans/link/:id/checkout` | 12 a minute | 120 a minute |
| `check` | `GET /bookings/:id/payment`, `POST /bookings/verify`, `POST /plans/verify`, `GET /plans/link/:id?check=1` | 40 a minute | 400 a minute |
| `problem` | `POST /payments/problem` | 10 in 10 min | 120 in 10 min |

- Counted in the database (`take_rate_limit()`, `20270110090000_rate_limits.sql`), since each copy of the function has its own memory. It clears old keys itself.
- Address limits are generous on purpose: many phones share one address on Indian mobile networks. The payment check asks every 4 seconds, so keep `check` above 30 a minute.
- Addresses, emails and ids are stored only as keyed hashes. The address is Cloudflare's `cf-connecting-ip`, else the first `x-forwarded-for`.
- If the count can't be read, the call goes ahead: a limiter that's down mustn't stop anyone from paying.
- Webhooks, cron and the dashboard's routes aren't limited (they prove who they are).
- A new public route that calls a gateway: `const limited = await limit(c, "<rule>", subject); if (limited) return limited;`.

## Routes

| Route | Who | What |
|---|---|---|
| `GET /api/health` | anyone | Is the backend up |
| `GET /api/health/deep` | anyone (UptimeRobot) | `DeepHealthResponse`, `Cache-Control: no-store`: reads the sweep's row in `job_heartbeats` (so the database answered). 200 `ok: true`; 503 `ok: false` when the database is down or not set up, or the sweep last finished over 15 minutes ago (`late`). A sweep that never ran (`not_started`, a project without pg_cron like test) is fine. Says nothing private. The release pipeline keeps using the shallow `/health` |
| `POST /api/account/welcome` | signed-in visitor (`Authorization: Bearer <access token>`) | Sends the welcome email once per account (`docs/supabase/SKILL.md` → Welcome email). Acts with the visitor's own session; tests stand in for Supabase and Resend through the `fetch` passed to `createApp` |
| `GET /api/bookings/availability?service=<slug>` | anyone | Open times to the end of the booking window (rules: `booking.config.ts` with the dashboard's saved `availability` laid over it − confirmed sessions with their gap − `time_off` − Google busy times); for a combo also `form`, its form as published now |
| `POST /api/bookings/order` | anyone (signed in: the booking joins the account) | Validates (zod), re-checks the time, holds it 10 min, creates the gateway's order (Razorpay: manual capture; the published price) With `marketing: true` (the tick box) the email is subscribed to marketing emails. |
| `POST /api/bookings/verify` | anyone | `{ bookingId, result }`: the payment window's result as the gateway gave it (Razorpay: order id, payment id, signature; Cashfree and PhonePe: the order id, checked by asking the gateway), checked by that gateway (`verifyResult`); booking → awaiting approval, emails client + owners |
| `GET /api/bookings/:id` | anyone with the id | The status page's view (no contact details); `payment.failureReason` is the gateway's reason for the last failed attempt; `payment.refundingPaise` what's being refunded and isn't back yet |
| `GET /api/bookings/:id/payment` | anyone with the id | The client's "Checking your payment" screen (asked every 4 s for up to 3 min): while a booking made in the last 2 days still waits for its payment, asks the gateway (`GET /orders/:id/payments` at Razorpay or Cashfree) and records what it says - a payment that went through moves the booking on as the webhook would, a failure keeps its reason - so the answer doesn't depend on the webhook. `{ state: "paid" \| "failed" \| "pending", booking }`; gateway unreachable: `pending` |
| `POST /api/bookings/:id/cancel` | the booking's own account | Releases a held payment or refunds a charged one under the policy |
| `POST /api/admin/bookings/:id/confirm` | owners and the team (`my_role()`) | Capture + Google event with Meet. Optional `{ startsAt, endsAt }` confirms at another time and/or length: any time Siddhesh chooses (outside the hours too; `in_past`, `bad_length`); a time already confirmed for someone else is refused (`time_taken`) before charging |
| `POST /api/admin/bookings/:id/details` | owners and the team | `{ details }`: corrects or adds what the client shared, on any booking; nothing required (like New booking; a combo's answers checked against its form), contact details untouched; history `details_changed_by_team`, nobody emailed |
| `POST /api/admin/bookings/:id/reschedule` | owners and the team | `{ startsAt, endsAt? }`: moves a confirmed session to any time that doesn't clash with another confirmed session, gap included (`time_taken`; outside the hours too), and/or to another length (5 min to 12 h, `sessionLength` in `booking.config.ts`, else `bad_length`); a running session can change only its end (`started`). Moves its calendar event; a new start emails the client (`rescheduled`), a new length alone doesn't (`resized`: the invitation updates) |
| `GET /api/admin/bookings/:id/times` | owners and the team | Open times the booking can move to (no minimum notice; its own time and calendar event don't count) |
| `POST /api/admin/bookings` | owners and the team | A booking made for a client (`createByOwner`): any consultation and future time that doesn't overlap a confirmed session (`time_taken`, `in_past`); `payment` `outside` / `free` (confirmed at once, calendar and Meet, the client's confirmation) or `link` with `payBy` (`held` until then, Razorpay order, `paymentLinkEmail`; `bad_deadline`); `notify` emails the client; `note` goes in the history; optional `websiteRef` ("VL-7K2QM8") links it to that website visit (`visitor_id`, `visit_id`; the response's `websiteRef`: `linked` / `not_found`) |
| `GET /api/admin/times?service=` | owners and the team | Open times for booking a consultation himself (owner rules) |
| `GET /api/bookings/:id/checkout` | anyone with the id | What the payment window needs to pay a payment link, or to pay again on the booking page while its time is held (`not_payable` once paid, cancelled or past its deadline; `payment_in_progress` while a payment is on its way). `?again=1`: that page opened the window before, so PhonePe is asked whether the order still takes payments (docs/booking-payments/SKILL.md → PhonePe → Paying again). The contact details come only for a payment link; for a website booking they are empty |
| `POST /api/admin/bookings/:id/decline` | owners and the team; a confirmed session: owners only (`owner_only`) | Decline a request (note), or cancel-and-refund a confirmed session; a session paid directly or free is cancelled without a refund (note emailed), an unpaid payment link is cancelled without an email |
| `POST /api/admin/bookings/:id/refund` | owners only (`owner_only`) | `RefundRequest` `{ amountPaise, cancel, note?, notify }` on a charged online payment (`not_refundable` otherwise). Never more than what's left after earlier refunds, pending ones counted (`too_much`); at least ₹1 (`too_little`) unless cancelling with nothing back. `cancel`: a confirmed session still to come (`cannot_cancel`) → `refund_pending` (or `cancelled` with 0), calendar event removed, `bookingDeclinedEmail` with all / part / no refund. Without it the booking stays as it is: `refunded_by_owner` in its history and `refundIssuedEmail`. `notify: false` sends nothing. When the gateway refuses, the refund is owed by hand instead and the answer says `refund: "by_hand"` (docs/booking-payments/SKILL.md → Refunds by hand) |
| `POST /api/admin/bookings/:id/refunds` | owners only | `RefundByHandRequest` `{ amountPaise, via?, reference?, refundedOn, note?, notify, replaces? }`: a refund sent by hand, recorded on a charged online payment or a booking paid directly (`not_refundable` otherwise). It settles what's owed first. `replaces`: a pending gateway refund marked done by hand (`not_on_its_way`, `bad_amount`). `too_much`, `too_little`, `bad_day`. `notify` sends `refundSentEmail` and a push |
| `POST /api/admin/subscriptions/:id/refunds` | owners only | The same for a plan or credit pack that was paid for (`not_refundable` for gifts); `cancelPlan` ends a running plan too |
| `PATCH` / `DELETE /api/admin/refunds/:id` | owners only | `RefundByHandEdit`: a refund sent by hand corrected or removed (`not_found`); money it settled goes back on the task when lowered or removed. `notify` on PATCH emails the corrected details |
| `POST /api/admin/refunds/:id/not-owed` | owners only | `NotOwedRequest` `{ note }`: a refund still to send by hand that isn't owed after all; the booking settles (`cancelled`, or `refunded` when part went back); the client isn't told |
| `POST /api/admin/clients` | owners only | `UpdateClientRequest` `{ email, name, phone, locale, newEmail? }`: the contact details on every booking with that email (`not_found` when none), `contact_updated` in each history, nobody emailed. `newEmail` moves the bookings to it (into that email's account if it has one, else `user_id` empty until it signs in) and the team's notes with them. Calendar invitations already sent keep the old address. Also saved on their record (`clients`), which a corrected email moves too (kept as is when the new email already has one), with their plans (`client_subscriptions`); a client with only a plan gets a record; `not_found` only when there's no booking, record or plan |
| `POST /api/admin/credits` | owners and the team | `GiveCreditsRequest` `{ email, name?, locale?, label?, lines, startDate, lastDate, payment, note?, notify }`: credits given without a plan (a credit pack, `client_subscriptions.kind = 'credits'`); the team complimentary only (`owner_only`); `bad_lines` / `bad_dates`. `payment.kind = "link"` (owners; `amountPaise`, `payBy` 1 hour to 7 days away and before the last day, else `bad_deadline`; `online_off` / `not_configured` like booking links) makes a payment link instead: a `plan_orders` row of kind `credits`, emailed `creditsLinkEmail`. Answers `GiveCreditsResponse` `{ subscriptionId, link }`. docs/subscriptions/SKILL.md → Credit packs |
| `POST /api/admin/credits/links/:id/cancel` | owners only | A payment link for credits not paid yet taken back (`not_cancellable` otherwise); nobody emailed. A payment already on its way still gives the credits |
| `GET /api/plans/link/:id` | anyone with the id | A payment link for credits for its page (`CreditLinkResponse`; 404 for anything but a link). `?check=1`: also asks the gateway's attempts and gives the credits when one was paid |
| `GET /api/plans/link/:id/checkout` | anyone with the id | What the payment window needs to pay a link (`not_payable` once paid, cancelled or past `payBy`; a pageOnce gateway's new order when its page ran out or its order failed, `payment_in_progress` while one is on its way; `?again=1` as for bookings). The result goes to `POST /api/plans/verify` |
| `POST /api/admin/clients/new` | owners and the team | `AddClientRequest` `{ name, email, phone, locale, gender?, birth?, note?, notify }`: a client added by hand (`clients`, with who added them); `already_client` (409) when the email is saved, has a booking (not just an unpaid attempt on the website) or a plan. `note` becomes a team note; `notify` emails `clientAddedEmail` (their language, Sign in button). New booking and Give a plan also save a newly typed client (`saveClient`, never over one already saved) |
| `POST /api/bookings/:id/details` | the signed-in client (their own booking) | `{ details, phone }` until the session starts (`awaiting_approval` or `confirmed`): saves them, records `details_changed`, emails the team (`ownerDetailsChangedEmail`). Unchanged: nothing happens. `cannot_edit` after the start, `missing_details` when the consultation's form needs more |
| `POST /api/admin/bookings/:id/meet` | owners and the team | A meeting link for a confirmed session still to come that has none (the sweep also does this by itself while Google is connected): without a body, a Google Calendar event with a Meet, or a Meet added to its event when it has none (`not_connected` when Google isn't); `{ url }` takes a pasted Google Meet link (`bad_meet_link` otherwise). Emails the client the link and records `meet_added` |
| `POST /api/admin/bookings/:id/notes/share` | owners and the team | a form with `files` (none for the note alone): emails the client, in their language, the note as formatted (`parseNote`) with the files attached (`sendEmail`'s `attachments`, Brevo or Resend); the files are never stored, only their names and sizes go into `session_notes.files` with `shared_at` (`mark_session_notes_shared`). Checked by `attachmentProblem` (`src/lib/notes/attachments.ts`): PDF, JPEG, PNG or text, at most 10 files and 15 MB together, else `bad_file` (400) or `too_large` (413); needs a note or a file; nothing is recorded if the email fails |
| `GET /api/admin/google`, `POST /api/admin/google/connect` / `disconnect` | status: owners and the team; connect and disconnect: owners only | The calendar connection; connect returns Google's consent URL |
| `GET /api/admin/calendar?from=&to=` | owners and the team | Google's side of the Calendar page's dates (at most 62 days, else `bad_request`): the booking calendar's events (busy, "Available", busy events made in the dashboard; not sessions or requests) and the other calendars' busy times (`CalendarGoogleResponse`; titles and links for owners only; `unavailable` when Google can't be reached) |
| `GET` / `PUT /api/admin/calendar/settings` | owners only | "Also invite" (up to 10) and the other calendars read for busy times (up to 5), each with whether the booking account can see it (`CalendarSettingsResponse`), and when Google's changes were last read |
| `POST /api/admin/calendar/events`, `PATCH`/`DELETE /api/admin/calendar/events/:id` | owners only | A busy event (`{ title, startsAt, endsAt }`, at most a day) written to the booking Google Calendar; changing (`PATCH`, the same body) and removing work only for those (`not_own`); `not_connected` without Google. CORS allows `PUT`, `PATCH` and `DELETE` for these (`app.ts`) |
| `POST /api/admin/bookings/:id/calendar` | owners and the team | `{ action }` for a session changed in Google Calendar: `accept` (move it to the event's time; `time_taken`, `in_past`; the client is emailed), `restore` (event back, or made again with a new Meet), `dismiss`; `no_flag` when nothing changed |
| `GET /api/content/publish` | owners and the team | Whether a deploy hook is set |
| `POST /api/content/publish` | owners and the team | Every saved draft goes live (`publish_content()`, logged in `content_publishes`), then the deploy hook rebuilds the site: `{ publishedAt, keys, build: "started" \| "not_configured" \| "failed" }` |
| `GET /api/google/callback` | Google (signed `state`) | Saves the connection (encrypted) and returns to the account page with `?google=…` |
| `POST /api/webhooks/<gateway>` (`/cashfree`, `/razorpay`, `/phonepe`) | the gateway (its signature, `parseWebhook`) | Payment authorised / captured / failed (with the gateway's reason, kept as `failure_reason`), refunds settling |
| `POST /api/push/subscribe`, `POST /api/push/unsubscribe` | signed-in visitor | This device's notifications on or off (`PushSubscribeRequest`, `PushUnsubscribeRequest`; `503 not_configured` without VAPID keys); docs/app/SKILL.md |
| `POST /api/admin/campaigns/:id/send` | owners only | Optionally `{ at }` (within 60 days): checks the draft (`empty`, `no_recipients`, `bad_time`, `not_draft`, `not_configured`, `file_missing` naming the file), drops pictures taken out of its text, schedules it, and when it's due now starts sending at once (`CampaignActionResponse`). Campaign routes don't need the payment gateway's keys |
| `POST /api/admin/campaigns/:id/cancel` | owners only | A scheduled campaign back to a draft, or one going out stopped (the rest skipped) |
| `POST /api/admin/campaigns/:id/test` | owners only | The campaign to the owner's own email, marked "[Test]", with its files (`TestCampaignResponse`); refused as `email_failed` with the email service's own words (`sendEmailWithReason`); answers the sender (`from`) and the service's `messageId` |
| `GET /api/offers` | public (a minute's cache) | Sales running now for everyone, and codes in the banner, with each consultation's price with them (`LiveOffersResponse`) |
| `POST /api/bookings/quote` | public | A consultation's price for this client: the best offer and the code's status (`QuoteResponse`); `POST /bookings/order` takes `code` and `expectPaise` |
| `GET /api/admin/payments/gateway` | owners only | The gateway new orders use (an owner's choice in `payment_settings`, else `PAYMENT_PROVIDER`), who chose it and when, and every gateway with `configured`, `canHold`, `live` (`PaymentGatewaysResponse`) |
| `POST /api/admin/payments/gateway` | owners only | `{ provider }`: new orders use it from now on; `not_configured` (409) when its keys aren't set. Orders made before keep their gateway |
| `POST /api/admin/payments/remind` | owners and the team | `PaymentReminderRequest` `{ bookingId }` or `{ orderId }`: emails the client "Having trouble paying?" again (Insights → Payments → Send reminder) while it can still be paid (`troubleOf`; else `409 nothing_to_pay`), recorded in `payment_reminders` with who sent it; `{ ok, at }` |
| `POST /api/admin/insights/weekly-test` | owners | Team → Send me a test: last week's Monday Insights email to the signed-in owner now, in their language, marked "[Test]" (claims nothing); `WeeklyTestResponse` `{ ok, to }`, `502 email_failed` when the email service refused it |
| `GET /api/admin/campaigns/delivery?id=…` | owners only | What the email service did with an email it accepted (`emailDelivery`: Brevo's event log for that message, or Resend's last event), oldest first (`EmailDeliveryResponse`); 502 `unavailable` when the log can't be read |
| `POST /api/marketing/unsubscribe` | anyone with the link's token | `{ token, campaign? }` (the unsubscribe page) or `?t=…&c=…` (a mail app's one-click button): no more marketing emails, counted on the campaign (`404 not_found` for an unknown token). `GET` with `?t=` only redirects to the website's unsubscribe page |
| `POST /api/marketing/resubscribe` | anyone with the link's token | `{ token }`: "Subscribe again" |
| `POST /api/e` | anyone (the site's `/e` Worker, or the browser on `npm run dev`; a `text/plain` beacon, no preflight) | A visit's pages and steps (`JourneyBeacon`, checked by `checkBeacon()` in `src/lib/insights/journey.ts`: at most 40 events, a day old at most). Robots are skipped; the city comes from the Worker's `x-vl-geo` header (`geoFrom`), never from the IP, which isn't read. Calls `record_visit_events()`; a leave beacon (`l: 1`, no events) only `visit_left()`; a ping (`p: 1`, no events, once a minute while the tab shows: Live now) only `visit_seen()`. Always 204 (`_shared/insights/events.ts`) |
| `POST /api/payments/problem` | anyone with the booking or order id (`text/plain` beacon) | `PaymentProblemRequest` `{ bookingId \| orderId, kind: "dropped" \| "not_opened", attempt, reason? }`: the payment window closed without paying or didn't open (`openCheckout` reports it). Noted only while that booking or order is still unpaid (`reportPaymentProblem`), once per `attempt`; `{ ok: true }`, 400 for a bad body |
| `POST /api/cron/sweep` | `pg_cron` (`x-cron-secret`) | Unpaid orders, overdue confirmations, finished sessions, Google Calendar's changes (`calendarFlags`), the requests' grey events, Meet links for sessions without one (`meetLinks`), reminder and review request emails, the next batch of campaigns going out (`campaignEmails`), one "Having trouble paying?" email each for payments still unpaid an hour after the last failed try (`paymentFollowups`, `sendPaymentFollowups`: the client and the owners, plus a push to the staff), on Monday from 8:00 IST Insights' Monday email to each owner with it on, once a week (`weeklyEmails`, `insights/weekly.ts`), Insights' urgent pushes (failing payments, requests about to expire, no bookings for unusually long; each once, to everyone with Urgent alerts on; `urgentPushes`, `insights/urgent.ts`), then `tidy_insights()` (yesterday's visitor hashes go; old days and failures merge into months), then the website's daily rebuild (from 00:05 IST, once a day; `siteRebuilt`) and an IndexNow ping for each new production build's fresh pages (`indexNow`; `site-refresh.ts`, docs/seo/SKILL.md → Fresh every day); keeps the project awake. Finishes by writing its heartbeat (`job_heartbeats`, `booking-sweep`) for `/health/deep`; a failed write is logged, never fails the sweep |

Booking errors are thrown as `BookingProblem(status, code, message)` and turned into `ApiErrorBody` centrally (`app.onError`). Details: `docs/booking-payments/SKILL.md`.

Emails are built in code (tables and inline styles, `color-scheme: light`), take colours from `src/config/theme.config.ts`, and are sent through Resend's HTTP API with an idempotency key (Edge Functions can't use SMTP ports). Preview one by rendering it to a file and opening it in a browser.

## Migrating later

| To | Do |
|---|---|
| Next.js | `src/app/api/[[...route]]/route.ts` mounting `createApp(readEnv(process.env, "next"))` with Hono's Next.js adapter (requires dropping `output: "export"`) |
| Node.js | `serve({ fetch: createApp(readEnv(process.env, "node")).fetch })` with `@hono/node-server` |
| Both | Update `NEXT_PUBLIC_API_URL`, the Razorpay webhook URL, the Google OAuth redirect and `pg_cron` targets; copy secrets |
