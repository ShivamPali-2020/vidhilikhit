---
name: vidhilikhit-supabase
description: Supabase in Vidhilikhit - project details, the schema and row-level security (profiles, admin emails, bookings, saved kundlis), sign-in (email code + Google), roles, guest bookings joining accounts, migrations and their tests, and the dashboard settings. Use before changing the database, auth or storage.
---

# Supabase

- Test: project `vidhilikhit`, ref `jvafbdaadvygldiergic`, region Mumbai (`ap-south-1`), free plan. Production: its own project (`vidhilikhit-prod`, Mumbai, free), set up as in `docs/deployment/SKILL.md` → Production set-up; every step below is done once per project.
- Keys: the **publishable** key is public (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`); the **secret** key, database password and access token are never committed, pasted into chat or put in `NEXT_PUBLIC_*`.
- Also here: the `api` Edge Function (`docs/backend/SKILL.md`) and the secret `ALLOWED_ORIGINS`.

## Files

| Path | What |
|---|---|
| `supabase/migrations/*.sql` | The schema, in order. `20261026120000_accounts.sql` = Phase 3; `20261027090000_profile_gender_welcome.sql` = gender + the welcome email; `20261031100000_bookings_payments.sql` = Phase 4 (payments, refunds, Google connection, the sweep); `20261031150000_booking_requests.sql` = only confirmed sessions take a time, and `move_booking` can change a booking's time; `20261031180000_availability_team.sql` = Phase 5 hours, time off and the team's names and booking emails; `20261031190000_site_content.sql` = the content store and publishing; `20261031200000_reviews.sql` = client reviews; `20261031210000_notes.sql` = team notes, session notes and the `session-files` bucket; `20261101090000_rashifal_overrides.sql` = Siddhesh's own Rashifal; `20261101100000_session_emails.sql` = reminder and review request emails; `20261101120000_owner_bookings.sql` = bookings the team makes (`made_by`, `paid_by`) and `set_owner()`; `20261101140000_team_role.sql` = owner and team roles (money owner-only, `booking_amounts()`), payment failure reasons; `20261102090000_payment_providers.sql` = payments name their gateway (`provider`, `provider_order_id`, `provider_payment_id`; refunds `provider_refund_id`); `20261102100000_push_subscriptions.sql` = devices with the app's notifications on; `20261105090000_simplify_dashboard.sql` = drops `rashifal_overrides` and the page-word / Rashifal-sentence documents, and limits the content store's keys; `20261105100000_email_marketing.sql` = subscribers, campaigns and their recipients; `20261105110000_client_tags.sql` = Loyal by an owner's choice, tags, and campaigns to Loyal clients or a tag; `20261105120000_notes_by_email.sql` = session files go by email, not Storage: `session_notes.files` (names and sizes only), `mark_session_notes_shared(booking, files)`, and the `session-files` bucket's policies dropped; `20261105130000_campaign_media.sql` = campaign pictures (`campaign-images`, public) and attached files (`campaign-files`, private, kept while it goes out), `email_campaigns.attachments`, and a campaign that emailed anyone can't be deleted; `20261105140000_review_social.sql` = a reviewer's social account (`social_network`, `social_handle`, `social_public`; `clean_social_handle()`), taken by `submit_review()` and given by `approved_reviews()` only when public; `20261106090000_hand_picked_audiences.sql` = `email_subscribers.subscribed` may be null (never asked; added by the backend before a hand-picked campaign emails them, for the unsubscribe link); `20261106100000_payment_gateway.sql` = `payment_settings`, the gateway owners choose in Settings; `20261107090000_offers.sql` = offers, each booking's price and offer, what a gateway's own offer took off, the limits trigger, and `move_booking()` recording what a gateway charged; `20261110090000_sweep_url.sql` = the sweep job reads its address from the vault (`project_url`), so test and production each sweep their own backend; `20261123090000_job_heartbeats.sql` = when each scheduled job last finished, for UptimeRobot (`GET /api/health/deep`); `20261123100000_direct_payment_details.sql` = how a booking paid directly was paid (`paid_via`) and its reference (`paid_reference`), owners-only via `booking_direct_payments()`; `20261123110000_plan_direct_payment.sql` = the same for plans paid directly (`client_subscriptions.paid_via` / `paid_reference`, `subscription_direct_payments()`, `set_subscription_direct_payment()`, `subscription_events.kind += 'payment_details'`); `20261127090000_phonepe.sql` = PhonePe in `payment_settings`, a payment's kept gateway page (`payments.checkout_url`, `checkout_expires_at`, backend only), and `current_payment_gateway()` (the id only, for the website's build); `20261215090000_clients.sql` = clients the team adds (`clients`), the Clients list and the pickers including those added or with a plan, and a proven account's profile filled from the record once (`fill_profile_from_client()`); `20261216090000_credit_packs.sql` = `client_subscriptions.kind` (`plan` / `credits`: credits given without a plan, never naming one), readable like the rest, and `dashboard_subscriptions()` returning it (docs/subscriptions/SKILL.md → Credit packs); `20261217090000_credit_links.sql` = payment links for credits as `plan_orders` of kind `credits` (`pay_by`, who made it, the note, a kept page; status adds `cancelled`), and `dashboard_credit_links(email)` for owners (docs/subscriptions/SKILL.md → Credit packs → Payment link); `20261218090000_insights.sql` = the dashboard's Insights (Insights, below): `bookings.source`, payment problems and their follow-ups, the daily visitor counter, and the `insights_*` functions; `20261219090000_manual_refunds.sql` = refunds by hand (docs/booking-payments/SKILL.md → Refunds by hand): `refunds` for bookings (also paid directly) and plans, refunds still to send by hand (`owed`), the `check_refund_total()` guard, clients reading their own plan refunds, refund history steps for owners only, and past silent refund failures turned into tasks (tests `supabase/tests/manual-refunds.test.ts`); `20261220090000_insights_tracking.sql` = Insights v2 tracking (Insights below): visits and daily rollups, journeys on bookings and plan orders, the WhatsApp ref, the money ledger, payment reminders (tests `supabase/tests/insights-tracking.test.ts`); `20261221090000_utm_tracking.sql` = the link's tags (Insights below): `site_visits.medium` / `content` / `link`, `site_days.campaigns` / `mediums`, journeys keeping them and the links seen (tests `supabase/tests/utm-tracking.test.ts`); `20261222090000_marketing_links.sql` = the dashboard's Marketing links (`docs/dashboard/marketing.md`): `marketing_links`, `marketing_link_days`, `marketing_overview()` and `marketing_link_story()` (tests `supabase/tests/marketing-links.test.ts`); `20261223090000_signed_in_visits.sql` = visits made while a client is signed in linked to their account (`visit_people`, `link_visit()`, `client_visits()`; tests `supabase/tests/signed-in-visits.test.ts`); `20261224090000_clients_in_profiles.sql` = clients in their profile only (the team's added clients get accounts, `clients` retired; name and phone copied to Authentication → Users; Profiles and the team's clients, below); `20261225090000_insights_command_centre.sql` = Insights Step 2's numbers (Insights below): the team's tests left out, Pulse, the money goal, Needs attention, interested but didn't book, the lists behind every number; `20261226090000_insights_journey.sql` = Insights' Journey tab (Insights below): the path, the Flow and the visits behind them; `20261227090000_insights_website.sql` = Insights' Website tab (Insights below): where visits and bookings came from, campaigns, and the rows behind them; `20261228090000_insights_revenue_consultations.sql` = Insights' Revenue (owners) and Consultations tabs (Insights below); `20261229090000_insights_payments.sql` = Insights' Payments tab (each gateway's and method's own failure rate, the period before, the team's tests left out) and the old Overview, Bookings, Money and Website functions dropped (Insights below); `20261230090000_insights_clients.sql` = Insights' Clients tab: life stages (`client_facts()`, `client_stage()`), Loyal and On a plan, the come-back grid, where new clients came from, the team left out, and the clients behind each number (`insights_client_rows()`; Insights below); `20261231090000_insights_offers_plans.sql` = Insights' Offers & plans tab (`insights_plans()` replaced: offers' results with new clients won, codes typed, plans ending and renewed), `insights_client_rows('ending')`, and reviews and kundlis for the Website tab (`insights_website_extras()`; Insights below); `20270101090000_insights_alerts.sql` = Insights' alerts (Step 3.1): the Team page's alert settings on `admin_emails`, `insights_alerts_sent` (each alert once), the Monday email's week (`insights_weekly()`) and the urgent pushes' facts (`insights_urgent()`; Insights below); `20270102090000_insights_tools_people.sql` = Insights Step 3.2: the free tools' results and PDFs (`tool_used`, `pdf`), leave beacons (`visit_left()`), the daily `tools` and `rashis`, the Free tools card, a person's journey and the latest people (Insights below); `20270103090000_insights_tool_visits.sql` = a free tool's step opens its visits, and Journey's Other ways in counts results and PDFs (Insights below); `20270104090000_live_now.sql` = Live now (below); `20270105090000_website_codes.sql` = 6-character website codes (below); `20270106090000_drop_clients.sql` = the retired `clients` table dropped, only once empty (Profiles and the team's clients, below); `20270107090000_payment_comebacks.sql` = who had trouble paying and came back to the website (`payment_comeback()`, `cameBack` on `insights_payment_problems()` rows and per outcome in `insights_payments()`, `p_outcome = 'back'`, `planWords`; docs/dashboard/SKILL.md → Insights → Payments); `20270108090000_tool_nudges.sql` = the free tools' nudges counted: the `asked` journey step (524288) in the visits, the daily `tools`, the Free tools card and its visits (docs/dashboard/insights-tracking.md; tests `supabase/tests/tool-nudges.test.ts`); `20270109090000_nudge_card.sql` = the corner nudge card counted: `nudged`, `nudge_ask`, `nudge_book`, `card` per tool in the daily `tools` and the Free tools card, and its visits (tests `supabase/tests/nudge-card.test.ts`) |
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
| `profiles` | One per account: email, name, phone, locale, own birth details, gender, `welcomed_at`; a client the team added has `added_by` / `added_by_name` / `added_at` (below: Profiles and the team's clients). The name and phone are copied to the sign-in account (`sync_auth_user`) | Reads and edits **own** row; only `full_name`, `phone`, `locale`, `birth_details` and `gender` can change | Read all |
| `admin_emails` | Emails allowed into the dashboard; `is_owner` for Siddhesh (and any other owners); `name`; `notify` (gets booking emails; null = owners yes, team no) | - | **Owners only**: read, add or remove team members, change anyone's `name` / `notify`; `is_owner` changes only through `set_owner()`. Team members can neither see nor change it |
| `availability` | One row (`id` is always true): weekly `hours` (checked by `valid_hours()`), `gap_minutes`, `step_minutes`, `min_notice_minutes`, `max_days_ahead`; `updated_by` stamped. Until it exists the backend uses `booking.config.ts` | - | Read and write |
| `time_off` | Days or hours nobody can book (`all_day`, private `note`) | - | Read, add, change, remove |
| `site_content` | The content store: per document `key` (only `site`, `services`, `services:<lang>`, `pages`, `booking`, `layout:<page>`: the `site_content_known_keys` check) its changes from the seed files as `draft` and `published`, `has_changes` (generated), `updated_by`, `published_at` | - | Read; save drafts (only `key` and `draft` can be written; `published` changes only through `publish_content()`). `site` (business details) and `services` (prices, lengths, order, shown) are written by owners only; the team writes the rest |
| `content_publishes` | Each publish: when, by whom, which keys | - | Read |
| `team_notes` | Private notes about a client (`client_email`) or one booking (`booking_id`) | - | Read, add, change, delete |
| `session_notes` | One per booking: what Siddhesh shares with the client (`body`), `shared_at` (when the backend emailed them) | Reads notes on **own** bookings | Read, write |
| `reviews` | Client reviews: name, text, `lang`, `service_slug`, `place`, `highlight` (must be words of the text), `status` pending / approved / hidden, `source` client / added / imported, private `email`, `booking_id` (reference matched), `position`, `approved_at` | - (they send them through `submit_review()`) | Read, approve, hide, edit, order, delete; add only as `added` or `imported` (never as a client's) |
| `email_subscribers` | Who said yes to marketing emails, by `email`: `name`, `locale`, `subscribed` (true; false: said no, never emailed again; null: never asked, emailed only because an owner chose them for a tag or chosen-clients campaign), `changed_by` (booking / account / team / link), `changed_at`, and `token` (the unsubscribe link's secret) | Their own through `my_marketing()` / `set_my_marketing()` | **Owners** read (not `token`); change through `set_subscription()`; team members none |
| `email_campaigns` | Marketing emails: `kind`, `subject`, `body` (the notes editor's marks), `audience` (`all` / `loyal`: those who said yes; `chosen` with `chosen` emails / `tag` with `tag_id`, null once the tag is removed: everyone in them but those who said no), `status` draft → scheduled → sending → sent / cancelled, `send_at`, counts (`recipients`, `sent`, `failed`, `unsubscribed`) | - | **Owners** read; write `kind`, `subject`, `body`, `audience`, `chosen` while a draft; delete drafts and stopped ones. Status and counts: backend only |
| `client_loyalty` | Owners' choices about Loyal by `email`: `loyal` true or false (otherwise 10 sessions held decide, `src/lib/clients/loyalty.ts`) | - | Read (the team too); owners change it through `set_loyalty(email, loyal)` (null: back to the count; synced with `client_badge_overrides` `loyal`) |
| `client_badge_overrides` | Owners' manual grants/removals (`granted` true or false) for `regular`, `loyal`, `premium`, `longterm` by `email` (`20261115090000_badge_overrides.sql`) | Own rows through `my_badge_overrides()` | Read (the team too); owners change through `set_client_badge(email, kind, granted)` (null: back to the rule) |
| `client_tags` / `client_tag_members` | Tags owners make (`name`, unique ignoring capitals) and who has each (`tag_id`, `email`; removing a tag removes them) | - | Read (the team too); owners add, rename, remove, tag and untag |
| `email_campaign_sends` | One row per recipient of a campaign (`queued` → `sending` → `sent` / `failed`, or `skipped` when they unsubscribed first), kept, with `name`, `locale` and `picked` (what made their copy theirs; `20261107110000_campaign_recipients.sql`) | - | **Owners** read |
| `bookings` | Bookings, written only by the backend (secret key). **`amount_paise` isn't readable from the website** (column grants: every other column is granted to `authenticated`, so a column added later must be granted too, and `select *` is refused); owners and the booking's client read amounts through `booking_amounts(ids)`. `gap_minutes` / `busy_until` (end + gap), `confirm_by`, `calendar_event_id`, `reminded_for` (the session time last reminded), `review_asked_at`, `made_by` (the admin who made it in the dashboard), `paid_by` (`online`, `outside` = paid to Siddhesh directly, `free`). Paid directly: `paid_via` (`upi`, `bank_transfer`, `cash`, `card`, `other`) and `paid_reference` (1-100 characters, for invoices), both optional, only when `paid_by = 'outside'`; **not granted** (money, like the amount): owners read them through `booking_direct_payments(ids)` (team members and clients get nothing). Tests: `supabase/tests/direct-payment-details.test.ts`. Confirmed sessions can't overlap (exclusion constraint); requests may | Reads **own** | Read all |
| `payments` | One gateway order per booking (`provider`, default `razorpay`, with its `provider_order_id` / `provider_payment_id`, unique within a gateway): `authorized` (held) → `captured` (charged) / `refunded`, `refunded_paise`; `failed` with `failure_reason` (Razorpay's words) and `failed_at` for the last failed attempt (kept when a later one succeeds) | Reads payments of own bookings | **Owners** read all; team members none |
| `refunds` | Each refund (or a released hold: reason `released`; `owner_refund` / `owner_cancelled` from the dashboard) and its status | Reads refunds of own payments | **Owners** read all; team members none |
| `push_subscriptions` | Each device that turned the app's notifications on: `user_id`, `email` (the team's are found by it), `endpoint`, `p256dh`, `auth`, `locale` (docs/app/SKILL.md) | - | - (backend only; nobody on the website, owners included) |
| `rate_limits` | Calls counted for the public payment routes' limits: `key` (a rule and a keyed hash, never the address, email or id), `hits`, `resets_at`. Backend only, through `take_rate_limit()` (`20270110090000_rate_limits.sql`), which also clears old keys. docs/backend/SKILL.md → Rate limits |
| `job_heartbeats` | When each scheduled job last finished: `name` (primary key: `booking-sweep`; `daily-rebuild`, the last daily website rebuild started; `indexnow`, the `builtAt` of the last build sent to IndexNow), `ran_at`. Written by the sweep; `booking-sweep` is read by `GET /api/health/deep` (docs/deployment/SKILL.md → Monitoring), the other two by the sweep itself (docs/seo/SKILL.md → Fresh every day) | - | - (backend only; nobody on the website, owners included) |
| `google_connection` | One row: the Google account whose calendar takes bookings; refresh token encrypted by the backend | - | - (backend only) |
| `offers` | Sales and codes (`20261107090000_offers.sql`): discount, consultations, audience, window, limits, banner, paused, archived. `check_offer_limits()` holds the limits as bookings are made; bookings keep `list_price_paise`, `offer_id`, `offer_label`, `offer_discount_paise`, `gateway_discount_paise`, `gateway_offer`, and the details `offer_details` / `gateway_offer_details` (JSON, `20261107100000_offer_details.sql`; money columns and details through `booking_amounts()`, owners and the booking's client), payments `order_paise`, `gateway_offer`, `gateway_offer_details` | Owners | Owners (archive once used; delete only unused) |
| `payment_settings` | One row: the gateway new orders use (`provider`: razorpay / cashfree), `changed_by` (the owner's email), `changed_at`. No row: the `PAYMENT_PROVIDER` secret decides | - | - (backend only; owners change it in Settings through the backend) |
| `booking_events` | Each booking's history (notes here are client-visible) | Reads history of own bookings | Read all |
| `saved_kundlis` | Charts a person keeps (max 100) | Full control of **own** (only `label` can be edited) | - (private) |

**"Only these columns can change" is a column grant, so never upsert those tables from the browser.** PostgREST's upsert (`.upsert()`) writes every column it's given, the key too, and Postgres checks that before running it, so it's refused ("permission denied", 42501) even for a new row. Update the allowed columns, and insert when nothing was updated (`saveDraft` in `content-data.ts`, `saveSessionNote` in `notes-data.ts`; the database tests check the upsert stays refused).

Functions:
- `is_admin()` / `is_owner()`: true when the signed-in person's **verified** email is in `admin_emails`.
- `set_owner(email, owner)`: an owner makes a member an owner or a team member (the Team page); it locks the owners first and refuses to leave the team without one.
- `my_role()`: returns `'owner' | 'admin' | 'client'` (`admin` is a team member).
- `booking_amounts(ids uuid[])`: the amounts of those bookings: all for owners, a client's own for them, none for team members.
- `claim_my_bookings()` (see below).
- `my_marketing()`, `set_my_marketing(subscribed)`: the signed-in person's own yes or no to marketing emails (proven email only). `set_subscription(email, subscribed)`: owners only, for a client who agreed (or asked to stop) another way; the name and language come from their latest booking or account.
- `submit_review(name, text, lang, service, place, email, reference, consent)`: anyone may call it; checks everything, needs consent, ignores the same words twice in a day, refuses while 300 wait, links a matching booking reference. `approved_reviews()`: the approved ones in order, without email (public; the build reads it).
- `owns_booking(id text)`: the signed-in person's account holds that booking (used by the session notes and Storage policies). Backend only: `mark_session_notes_shared(booking)`.
- `published_content()`: every document's published changes; callable by anyone (it's the public website's content; the build calls it with the publishable key).
- Backend only: `publish_content(p_by)` copies every changed draft to `published` in one step, logs it and returns the time and keys (with nothing new it still logs, as a rebuild).
- `team()`: the team for the dashboard (owners first) with names, booking emails and `last_sign_in_at` from `auth.users`; empty for anyone who isn't an owner. `my_verified_email()`: the signed-in person's proven email.
- `claim_welcome()`: marks the person's profile as welcomed and returns its email, name, language and gender - once, and only after the email is proven. `release_welcome()` gives a claim from the last 10 minutes back (when the email couldn't be sent).

- Backend only (`service_role`): `claim_reminders(before, min_ahead)` and `claim_review_requests(after, within, quiet)` mark and return the bookings due each email (`docs/booking-payments/SKILL.md`); `move_booking(id, from[], to, kind, note, patch)` moves a booking and records it in `booking_events` in one step (nothing if it already moved; `p_patch` may also set a new `starts_at` / `ends_at`; it refuses to confirm onto another confirmed session); `expire_stale_holds()`; `complete_past_bookings()`.

Internal functions (`attach_guest_bookings`, `fill_profile_from_client`, the trigger functions) can't be called from the website.

Triggers:
- `on_auth_user_created`: creates the profile, taking the name from Google or the sign-up data and the visitor's language.
- `on_auth_user_changed`: keeps the profile email current and attaches guest bookings.
- `updated_at` on profiles, bookings, payments and refunds; `stamp_editor()` sets `updated_at` and `updated_by` on `availability` and `time_off`.
- `bookings_set_busy_until`: `busy_until` = `ends_at` + `gap_minutes`.
- `saved_kundlis_limit`: stops at 100 saved kundlis per person.

### Guest bookings join the account

A guest booking keeps `user_id` empty, with the `contact_email` the guest typed. It joins an account **only after that email is proven**:
- by the trigger, when an account becomes verified (Google sign-up, or the first sign-in code used);
- by `claim_my_bookings()`, which the account page calls on every load, for bookings made later as a guest.

A booking that already belongs to an account is never moved.

A client the team added already has an account (below), proven when it was made, so their guest bookings join it at once.

### Profiles and the team's clients

Clients live in their **profile only** (`20261224090000_clients_in_profiles.sql`; until then a separate `clients` table: the rows it couldn't move were given accounts by the sweep, and `20270106090000_drop_clients.sql` dropped it, refusing while any row was left). Tests: `supabase/tests/clients.test.ts`, and the backend's in `bookings.test.ts`.

- **The team adds a client** (Add client, or by booking for them or giving them a plan): the backend makes their **sign-in account** through Supabase Auth's admin API (`supabase/functions/_shared/client-accounts.ts`, `createAuthAdmin()` in `supabase.ts`): email already proven, no password, **nobody emailed**. `handle_new_user` makes the profile from it, and the backend fills what the team typed in the profile's **empty** fields (never over what's there). They sign in later with Google or a code (Supabase links Google to the same account by the email) and find their bookings, plans and details there.
- **Who added them**: `added_by` (null once that person leaves the team), `added_by_name`, `added_at`. The Clients list and the pickers count a profile with `added_at` as a client even with no bookings. An account the team made gets `added_at` = its `created_at`; Insights' sign-ups count only accounts the clients made (`added_at` null, or later than the account: someone who signed up and was added afterwards).
- **Someone who already has an account** keeps it: Add client fills its empty fields and notes them as added; a booking or plan the team makes for them only fills empty fields.
- **An owner's corrections** (`updateClient`) write the profile too: it's the client's one record, and they see it on their account page. A corrected email moves an account **nobody signed in to yet** to the new email (or deletes it, if that email has its own account); a client's own sign-in email is never changed (their bookings move, as for guests).
- `client_account(email)` (the team): `used` (signed in at least once), `ready` (made by the team, never signed in), or null. The client's page shows it ("Account ready, hasn't signed in yet").
- **Authentication → Users shows the profile's name and phone**: the `profiles_sync_auth_user` trigger copies `full_name` to `user_metadata.name` and `full_name` (what Studio shows as Display name) and the phone to `auth.users.phone` (digits with the country code, no "+": `auth_phone()`; an older 10-digit number is Indian). Supabase allows a phone on **one account only**: the first account with a number gets it; another sharing it (family members) keeps it on the profile only. SMS sign-in stays off, so the phone there is only shown. A problem there is only a warning: it never stops a profile from saving. Signing in with Google can put Google's name back on the account until the profile is next saved.

### Roles

- **Owners** (Siddhesh, and anyone made an owner) see and do everything. **Team members** (on `admin_emails`, not owners; `my_role()` says `admin`) run bookings and the website without seeing money: no payments, refunds or booking amounts, no prices or business details (`services`, `site`), and not the team list. Both count once they sign in with that email.
- Owners and team members see an **Open dashboard** button on their account page; the dashboard checks `my_role()`. Owners add and remove team members, and make others owners, on the dashboard's Team page.
- Security is in the database, not the UI: the policies and grants above, and the backend's admin routes check `my_role()` (refunds, cancelling a confirmed session, changing a client's details and connecting Google Calendar are owners only).
- **First owner** (run once in Dashboard → SQL Editor, with his real address):
  `insert into public.admin_emails (email, is_owner) values ('his-email@example.com', true);`
  Never commit real emails into migrations.

### Welcome email

Sent once per account, right after the first sign-in (`POST /api/account/welcome`, `docs/backend/SKILL.md`). The website calls it with the visitor's session; the backend checks the session with Supabase Auth, claims the welcome (`claim_welcome()`), and sends the email through Brevo's API (or Resend's, while there's no Brevo key) in the person's language (`supabase/functions/_shared/emails/`). If the service refuses, the claim is given back and the next visit tries again. The backend never needs the secret key for this.

### Scheduled sweep (pg_cron)

The bookings migration enables `pg_cron` and `pg_net` and schedules **`booking-sweep`** every 5 minutes: a `POST` to `…/functions/v1/api/cron/sweep` with the header `x-cron-secret` read from the vault (`vault.decrypted_secrets`, name `cron_secret`). The backend compares it with its `CRON_SECRET`. The sweep frees lapsed holds, declines bookings past `confirm_by`, completes finished sessions, and keeps the free project from pausing. The test database has no pg_cron, so the block skips itself there. Check runs in Dashboard → Integrations → Cron (or `select * from cron.job_run_details order by start_time desc limit 5;`).

### Insights

`20261218090000_insights.sql` (docs/dashboard/SKILL.md → Insights). Everything adds up in the database; the dashboard gets totals only.
- **Read functions** (granted to `authenticated`, each checks `is_admin()` through `insights_check()`, which also refuses spans over ~2 years): `insights_overview`, `insights_bookings`, `insights_money` (owners only: "owners only"), `insights_clients`, `insights_website`, `insights_plans` (offers and marketing null for the team), `insights_payments`, all `(p_from, p_to, p_prev_from, p_prev_to, p_unit)`; and `insights_payment_problems(p_from, p_to, p_outcome, p_limit, p_offset)`. Money is null for the team. Shared rules: `went_through(status)`, `session_held(status, ends)`, `insights_bucket(ts, unit)` (India day, Monday week or month), `payment_outcome(booking, order)` (recovered / other / open / lost).
- **`bookings.source`**: where a website booking came from (`utm_source` or the referring site, cleaned; `^[a-z0-9][a-z0-9._-]{0,39}$`).
- **Payment problems** (backend only; RLS on, nothing granted): `payment_failures` (kind `error` / `dropped` / `not_opened`, a booking or a plan order, the gateway, try id unique per gateway, method, code, reason, source, category, amount); `payment_followups` (one per booking or order: `claimed`, `emailed` or `skipped`); `payment_failure_months`. Functions: `note_payment_failure(...)`, `claim_payment_followups(quiet '1 hour', within '2 days', limit)`, `mark_payment_followup(...)`.
- **Visitors**: replaced by Insights v2 tracking (below).
- **Keeping it small** (`tidy_insights()`, run by the sweep): hashes and secrets older than today go; finished days keep their top 10 pages and sources; days and payment failures older than 13 months (from the start of this month) merge into monthly rows. About 1 KB a day.
- Tests: `supabase/tests/insights.test.ts`.

`20261220090000_insights_tracking.sql` (Insights v2 tracking, explained in `docs/dashboard/insights-tracking.md`; replaces the visitor counter above: `visitor_salts`, `site_visitors`, `site_months`, `record_visit` and the old `site_days` are dropped):
- **`journey_steps()`**: the step names and bits (same as `JOURNEY_STEPS` in `src/lib/insights/journey.ts`; tested).
- **`site_visits`** (backend only; RLS on, nothing granted): one row per visit (anonymous visitor ID, visit ID, `ref` `VL-XXXX`, start and last seen, new visitor, source, campaign, landing, language, device, city/region/country, views, steps, the first 80 events `[seconds, name, detail]`). `record_visit_events(...)` adds to it (refuses starts over a day old or in the future; the visitor must match). Kept 90 days.
- **`site_days`**: one row per India day rolled from `site_visits` by `roll_site_day(day)` (visitors, new visitors, visits, views, steps incl. `looked`, maps of sources, landings, pages, consultations, devices, languages, cities); `closed` once the day is over. Kept 5 years. `site_totals(from, to)` adds them up for `insights_overview` / `insights_headline` / `insights_website`.
- **Journeys**: `bookings` and `plan_orders` get `visitor_id`, `visit_id` (not granted to `authenticated`). `journey_of(visitor, visit, at)` builds the journey; `copy_journeys()` stores it in `journeys` (one per booking or plan order) a day after, kept forever.
- **Ref**: `visit_by_ref(text)` (backend: the visit with that ref, WhatsApp taps first, then the latest); `website_ref(text)` (staff, the New booking preview; null when not found).
- **`money_ledger`** (a view; no API role can read it): every rupee in or out by the day it moved (online payments captured, direct bookings, plans and credits paid online or directly, refunds negative on `refunded_on` or the day given). `insights_money`, `insights_money_total`, `insights_money_parts` read it; `insights_ledger(from, to, kind, limit, offset)` (owners) lists its rows, staff bookings flagged.
- **Reminders**: `payment_reminders` (email or whatsapp, when, who); `note_payment_whatsapp(booking, order)` (staff); `payment_trouble_of(booking, order)` (backend: email, tries, last problem). `claim_payment_followups()` skips anyone emailed a reminder since their last try. `payment_outcome()` now says `recovered` only for the same consultation (or plan) and `other` for something else.
- **`tidy_insights()`** (the sweep): rolls today and any day with newer visits, closes finished days, copies journeys, drops visits after 90 days and days after 5 years, merges old payment failures, drops old reminders.
- Tests: `supabase/tests/insights-tracking.test.ts`.

`20261221090000_utm_tracking.sql` (the link's tags, `docs/dashboard/insights-tracking.md` → Where a visit came from):
- **`site_visits`** gains `medium`, `content` and `link` (the saved link's `utm_id`; kept even when it matches none; indexed). `record_visit_events(...)` is replaced by one taking `p_medium`, `p_content`, `p_link` (defaults null, so a backend from before still works), kept from the visit's first beacon.
- **`site_days`** gains `campaigns` and `mediums` (`{ word: visits }`, top 20; `none` for visits without a medium), rolled by the new `roll_site_day()`.
- **`journey_of()`** adds medium, content and link to `first` and `visit`, and `links`: every link seen before the booking, the latest last.
- Tests: `supabase/tests/utm-tracking.test.ts`.

`20261222090000_marketing_links.sql` (the dashboard's Marketing page, `docs/dashboard/marketing.md`):
- **`marketing_links`**: saved links (`id` from `new_link_id()`, 6 characters, the link's `utm_id`; name, place, source, medium, content, occasion, campaign, page, lang, offer code, who made it, archived). RLS: staff (`is_admin()`) read, add and update (only the columns New link and Edit write); nobody deletes. The `marketing_link_guard` trigger sets the maker from `admin_emails`, keeps the ID and maker, and once the link has visits refuses changes to where it points (`link_in_use`).
- **`marketing_link_days`** (no API role reads it): each link's day (visits, visitors, new visitors, looked, booking pages, chats, maps of pages, consultations, cities, devices), rolled by `roll_link_day(day)` from `tidy_insights()`, which now rolls links with the site's days.
- **`marketing_link_ids`** (a view, no API role): saved links plus email campaigns that went out (`email_link_id(campaign)` = `em-` + the first 8 hex digits, same as `emailLinkId()` in TS).
- **`booking_link(booking, visitor, at)`**: the last saved link before a booking (visits while kept, else the booking's journey); `link_bookings(from)`: bookings that went through, with their link and (from `money_ledger`) what they brought.
- **`marketing_overview(days)`** and **`marketing_link_story(link, days)`** (staff; null days = ever): JSON for the page and a link's story; money null and email campaigns left out for the team.
- Tests: `supabase/tests/marketing-links.test.ts`.

`20261223090000_signed_in_visits.sql` (signed-in visits, `docs/dashboard/insights-tracking.md` → Signed-in visits):
- **`visit_people`** (no API role reads or writes it): a visit's ID and the account's ID (`profiles`, on delete cascade), never the email; the India day it was linked. Its own table because the website links a visit as soon as it knows who's signed in, maybe before the visit's first beacon.
- **`link_visit(visit)`** (signed in): links the visit to `auth.uid()`, so the account is never what the browser says; false for staff (`is_admin()`), when another account has it already, or past 30 a day.
- **`client_visits(email)`** (staff): the client's 20 newest linked visits still kept, with the saved link's name and the booking made in each.
- `tidy_insights()` now also deletes links older than 90 days.
- Tests: `supabase/tests/signed-in-visits.test.ts`. The SQL Editor report `docs/dashboard/insights-queries.sql` is run by `supabase/tests/insights-queries.test.ts`.

`20261225090000_insights_command_centre.sql` (Insights Step 2, the Command centre; docs/dashboard/SKILL.md → Insights; on test, so later parts add new files):
- **The team's tests**: `is_team_email(email)` (on `admin_emails`). A booking, plan or ledger line whose client email is the team's is left out of Pulse, the lists and the warnings. `team_tests(from, to)` counts them apart. Bookings the team make for real clients count (the email is the client's).
- **`money_goals`** (no API role reads or writes it): a row per month an owner set or cleared the goal. A month's goal is the latest on or before it (`money_goal_for(day)`). `set_money_goal(paise)` (owners; null clears) sets it from this month on.
- **`insights_pulse(from, to, prev_from, prev_to, unit)`** (staff): `now` and `before` (`insights_pulse_parts`: visitors, signed-in clients, bookings that went through, of them from website visits, sessions held, money for owners).
  - Visitors are exact (each visitor once, from `site_visits`) when both periods are inside the 90 days visits are kept (`visits_kept_from()`). Otherwise they come from the daily totals, and `signedIn` is null.
  - Also: `series` per bucket, `tests`, `pace` (owners, this month: `insights_pace()`: money in so far, open payment links, the past 56 days' daily average × days left once the ledger goes back 8 weeks, the goal), `best` (`insights_best`: a calendar month's bookings/money beating every earlier month, after 2 months and at least 3 bookings; the busiest visitor day ever, after 14 days and at least 10), and `since`.
- **`insights_attention()`** (staff): `{ owner, items }`.
  - To-dos: `requests` waiting over 24 h (`hours` = the oldest), `refunds` owed (owners), and `interested` in the last 7 days.
  - Warnings, against the median of the 8 weeks before (`median_of`): `failures` (≥ 3 and ≥ 2× usual), `visitors` (usual ≥ 20 and under 60%, once 9 weeks of visits exist), and `source` (≥ 3 bookings in the 8 weeks before the last 2, none since).
  - Every item has a `value` that grows when it gets worse.
- **`interested_people(from, to)`** (internal): signed-in clients whose visit reached a booking page or further, with no booking past paying (or a team payment link waiting) and no plan paid since that visit started. Gives their latest such visit, its steps, and the consultation (from its events).
- **`insights_rows(list, from, to, limit, offset)`** (staff; up to 2,000 rows for Download CSV; `{ total, rows }`):
  - `bookings`, `fromVisits`, `sessions`, `tests`
  - `money` (owners; the ledger without tests, plus `paise`)
  - `visits` (plus `visitors`; who was signed in)
  - `signedIn`, `requests`, `links`, `interested`
  - Bookings' `paise` is null for the team; `booking_how()` names how each booking was made.
- Tests: `supabase/tests/insights-command-centre.test.ts`.

`20261226090000_insights_journey.sql` (Insights → Journey):
- **`journey_path()`**: the path's steps in order (visits, looked at consultations, a consultation, booking page, time, details, payment, booked), each with the `journey_steps()` bits that count as reaching it **or going further**, so the path only narrows. Equal to `PATH_STEPS` in `src/lib/insights/journey-path.ts` (the test checks). `journey_outcome(steps)`: booked, else `chat` (WhatsApp or call), else `book` (a booking page), else `looked`. `journey_extra_mask(key)`: whatsapp, call, tool, plan.
- **`insights_journey(from, to, prev_from, prev_to, source, device)`** (staff): `path`, `before` (the period before, same filters, while it's inside the 90 days), `side` (WhatsApp, call, tool and of those booked, plan), `sources` (top 8 with visits, following the device), `devices` (following the source), `flow` (`{source, outcome, visits}`: the six biggest sources, the rest `other`), `interested` (count). Older periods (`exact` false): the path from `site_days` (visitors per day per step), no filters, no Flow. An unknown device raises `bad device`.
- **`insights_visit_rows(from, to, step, outcome, source, device, limit, offset)`** (staff): the visits behind a step (reached it or further; or whatsapp/call/tool/plan), an outcome, a source (`other` = outside the period's top six) and a device; the same rows as `insights_rows('visits')`.
- Tests: `supabase/tests/insights-journey.test.ts`.

`20261227090000_insights_website.sql` (Insights → Website; '' means none in all three: no channel is direct, no campaign, no content):
- **`booking_origins(from, to)`** (internal): the period's bookings that went through (not the team's tests), each with the channel, source, campaign and content of the visit it was made in: `site_visits` via `bookings.visit_id` while it's kept, else `journeys.journey -> 'visit'`, else `bookings.source` (channel `unknown`, or '' for direct). `found` false: none of those (added by the team, WhatsApp without a website code). `paise`: the ledger's lines for the booking (refunds taken off).
- **`insights_sources(from, to, prev_from, prev_to, unit)`** (staff): `rows` (`{medium, source, campaign, content, visits, chats, bookings, paise}`, the visits per visit while kept, else null; at most 300), `totals` (visits, chats, bookings and money from the website, `offSite` and its money), `mediums` (older periods: each channel's visits from `site_days.mediums`), `campaigns` (12: visits from `site_days.campaigns`, bookings, the source and medium most visits had, the first and last day ever seen), `series` / `seriesBefore` (visitors per bucket from `site_days`), `pages`, `devices`, `langs`, `cities`, `signedIn` (null for older periods), `since`. Money is null for the team.
- **`insights_origin_rows(list, from, to, medium, source, campaign, content, limit, offset)`** (staff): `visits` (the rows of `insights_rows('visits')`) or `bookings` (from the website; the rows of `insights_rows('bookings')`, plus `paise` = what they brought in, owners) under a channel, source, campaign and content (null: any). Another list raises `unknown list`.
- Tests: `supabase/tests/insights-website.test.ts`.

`20261228090000_insights_revenue_consultations.sql` (Insights → Revenue, Consultations; the team's tests left out of both):
- **`insights_revenue(from, to, prev_from, prev_to, unit)`** (owners; the team get `owners only`): `now` / `before` (`revenue_parts()`: online, direct, plans and credits, refunds as a positive amount, net), `days` / `daysBefore` (`revenue_days()`: each India day with money, in parts), `waterfall` (`full` = paid + offers' and gateways' discounts, `offers`, `gateways`, `refunds`, `net`; full − offers − gateways − refunds = net), `services` (money less refunds per consultation, payments, refunds), `gateways` (online), `methods` (online methods and direct `paid_via`), `offers` (uses, discount, money), `refundReasons`.
- **`credit_value(subscription)`** (internal): the plan's price over the credits in its lines (0 for a free plan).
- **`booking_way(paid_by, made_by, visitor_id)`**: credit, free, website, whatsapp (made by the team with a visitor from a WhatsApp ref) or team.
- **`insights_consultations(from, to, prev_from, prev_to, unit)`** (staff; money null for the team): `total`, `before`, `held`, `services` (`{slug, combo, bookings, free, credit, paise, creditPaise, sessions, sessionsPaise}`: bookings made in the period with what they earn, and sessions held in the period by date with theirs), `ways`, `series` / `seriesBefore` (bookings per bucket), `heat` (sessions held or coming, by India weekday and hour), `leadDays`, `waitHours` (medians), `rescheduled`, `year` (the last 365 India days: bookings made and money in) and `yearFrom`.
- Tests: `supabase/tests/insights-revenue-consultations.test.ts`.

`20261229090000_insights_payments.sql` (Insights → Payments; replaces three functions, drops seven):
- **`insights_payments(from, to, prev_from, prev_to, unit)`** (staff): as before (`now` / `before` counts, `series`, `categories`, `outcomes`, `tries`, `older`), plus `seriesBefore` (all problems per bucket in the period before), `gateways[].paid` and `methods[].paid` (payments that went through with each, for its own failure rate; methods lower-case, plan orders have none). Tries, payments and plan orders whose email is on the team are left out everywhere (`older`, the monthly totals, has no email and stays whole).
- **`insights_payment_counts()`** (internal) and **`insights_payment_problems()`** leave the team's tests out too.
- **Dropped**, now unused: `insights_overview`, `insights_bookings`, `insights_money`, `insights_website` (the old tabs) and their helpers `insights_headline`, `insights_money_parts`, `insights_money_total`.
- Tests: `supabase/tests/insights-payments.test.ts` (and `insights.test.ts` checks the old functions are gone).

`20261230090000_insights_clients.sql` (Insights → Clients; replaces `insights_clients`, adds the rest):
- **`client_facts(at)`** (internal): each client (an email with a booking that went through made before `at`, the team's own left out) with their name and phone (latest booking), `first_at`, `back_at` (their second booking), `last_seen` (latest session started by `at`, else when they booked), `ahead_at` (next session after `at`) and sessions held by then.
- **`client_stage(first, last, ahead, at, new_from)`**: `new` (first booked since `new_from`), `returning` (last seen within 6 months of `at`, or booked ahead), `drifting` (6–12 months), `lapsed`. **`on_plan_emails()`** (internal): an active plan or pack now. **`booking_origin(source, made_by)`**: the source, else `team` or `untracked`.
- **`insights_clients(from, to, prev_from, prev_to, unit)`** (staff; money null for the team): `stages.now` (at the period's end) / `stages.before` (at its start, new = first booked in the period before), `badges` (`loyal`, `onPlan`), `series` / `seriesBefore`, `cohorts` (the last 12 India months, newest first: `clients` and `back` within 1, 2, 3, 6, 12 months, null until passed), `origins`, `top` (owners: most paid in the period by the ledger; the team: most sessions held), `everClients`, `repeatClients`, `daysToReturn`, `langs`, `signups`, `added`. The old `newNow`, `newBefore`, `active`, `returning` and `loyal` are gone.
- **`insights_client_rows(list, from, to, month, limit, offset)`** (staff): `new` / `returning` / `drifting` / `lapsed` (stage at the period's end), `loyal`, `onPlan`, `cohort` (`month`'s new clients); `{ total, subscribed, rows: [{ email, name, phone, firstAt, backAt, lastSeen, aheadAt, sessions, subscribed, paise }] }`, `paise` = all they've paid less refunds (null for the team); up to 2,000 a page.
- Tests: `supabase/tests/insights-clients.test.ts`.

`20261231090000_insights_offers_plans.sql` (Insights → Offers & plans; replaces `insights_plans` and `insights_client_rows`, adds two):
- **`offer_results(from, to)`** (internal): per offer, bookings that went through made in the stretch (the team's own left out): `uses`, `free` (nothing to pay), `new_clients` (the offer was on the client's first booking that went through), `discount`, `paise` (the ledger's lines for those bookings: payments less refunds).
- **`insights_plans(from, to, prev_from, prev_to, unit)`** (staff; money null for the team): `offers` (`{id, name, code, uses, free, newClients, discount, paise}`, by money for owners), `totals.now` / `totals.before`, `codes` (`tried`, `worked`, `failed`: visitors a day, from `site_days.steps`), `plans` (`active`, `endingSoon`, `started`, `renewals` `{ended, renewed}`: plans and packs that ended in the period and whether the client started another by 30 days after, `credits`, `links`, `checkouts`, `paise`). The team's own plans, orders and bookings are left out. The old answer's `offers` (top 10), `marketing`, `reviews` and `kundlis` are gone.
- **`insights_client_rows()`** gains `ending` (an active plan or pack ending in the next 30 days, soonest first) and every row `planName` / `planEndsAt` (null outside `ending`).
- **`insights_website_extras(from, to)`** (staff): `reviews` (`received` in the period through the review page, `shown` now) and `kundlis` saved in the period.
- Tests: `supabase/tests/insights-offers-plans.test.ts`.

`20270101090000_insights_alerts.sql` (Insights Step 3.1: the Monday email and urgent pushes):
- **`admin_emails`** gains `weekly_email` (the Monday email; null = on; only owners ever get it), `weekly_locale` (`en` / `hi` / `mr`) and `urgent_push` (on). Owners change them like a name (column grants under the "Owners edit the team" policy). **`team()`** is recreated returning them, `weekly_email` with the rule applied (on only for owners).
- **`insights_alerts_sent`** (`kind` `weekly` / `failing` / `expiring` / `quiet`, `key`; backend only, kept 400 days): **`claim_insights_alert(kind, key)`** is true only the first time; **`release_insights_alert(kind, key)`** gives it back when sending failed.
- **`insights_weekly(from, to)`** (backend only): `now` / `before` (bookings, money, visitors as Pulse counts them, plus `newClients`), `best` (`bookings`, `money`: beat each of the last 52 weeks, with at least 8 of them), `sources` (top 3 by bookings, not `direct`), `offers` (top 3 by new clients won), `failures` (`week`, `usual`: the median of the 8 weeks before), `drifting` (`now` at the week's end, `before` at its start), `todo` (`requests`, `refunds` owed, `interested` in 7 days, plans `ending` in 7 days, `drifting` now). The team's own emails are left out.
- **`insights_urgent()`** (backend only): `failing` (each gateway's failed tries in the last hour, errors and windows never opened, and the people), `paid` (payments that went through in that hour), `expiring` (requests whose confirm-by is within 2 hours), `quiet` (the last booking that went through, when bookings start, those in the past 56 days and their median gap in hours, visitors since that booking's day and the usual day before it). The rules that turn these into pushes are the backend's.
- Tests: `supabase/tests/insights-alerts.test.ts`.

`20270102090000_insights_tools_people.sql` (Insights Step 3.2: free tools, Rashifal and each person's journey; the tracking: docs/dashboard/insights-tracking.md):
- **`journey_steps()`** gains `tool_used` (131072) and `pdf` (262144). **`free_tools()`** (kundli, milan, manglik, panchang, rashifal, in order), **`tool_of_path()`** and **`rashi_of_path()`** (equal to `toolOfPath` / `rashiOfPath`; a test checks), **`visit_tool_marks(events)`** (a visit's `opened` / `used` / `pdf` per tool, in order; Rashifal's `used` = a sign's page, detail `period|rashi`).
- **`visit_left(visit, visitor)`** (backend only): a leave beacon moves a visit still going (heard from in 35 minutes) to now; never starts one.
- **`site_days.tools`** (`{tool: {opened, used, pdf}}` visitors) and **`rashis`** (`{"period|rashi": visitors}`), from **`roll_site_day()`** (replaced); the days still kept visit by visit were rolled again when it went out.
- **`insights_tools(from, to, prev_from, prev_to)`** (staff): `exact`, `tools` (`{key, opened, used, pdf, booked}`, booked = visitors who booked in that visit or a later one in the period; null from the daily totals), `rashis` (`{key, visitors}`), `before` (the period before's tools) and `follow` (`{total, rows}`: the five latest of **`insights_tool_people(from, to, limit, offset)`**, signed-in clients whose latest visit in the period used a tool, took a PDF or read a sign and who haven't booked or bought a plan since; the team left out; rows like Interested's plus `tool`, `did`, `detail`).
- **`insights_person(visit, email)`** (staff; one of them): a person's visits, newest first (100 at most): an account when the visit is linked to one, or its browser's visits are linked to exactly one (then their visits on any browser plus their browsers' visits made signed out), else the browser's visits linked to nobody. `person`, `ref`, `visits`, `views`, `seconds`, `firstAt`, `lastAt`, `first` (source, link and its name, landing), `device`, `city`, `steps` and `rows` (each visit with its `events` and the booking it led to). Null when there's nothing.
- **`insights_recent_visitors(from, to, source, device, limit, offset)`** (staff): one row per browser, newest first, with its latest visit, visits, views, steps and the signed-in person.
- Tests: `supabase/tests/insights-tools-people.test.ts`.

`20270104090000_live_now.sql` (Live now; docs/dashboard/insights-tracking.md → Live now): **`site_visits.seen_at`** (when the browser last said anything, pings included; null once it left; set by the trigger **`site_visits_seen`** / `site_visit_seen()` on every beacon with pages or steps, skipped while `visit_left()` runs, `vl.leaving`), **`visit_seen(visit, visitor)`** (backend only: a ping sets `seen_at` for a visit with a page or step in the last 30 minutes, never `last_at`), **`visit_left()`** (replaced: also clears `seen_at`), **`insights_live()`** (staff: `{count, today, rows}`, browsers seen in the last 2 minutes, newest arrival first, 100 at most, each with `page` and `pageAt`), **`insights_live_count()`** (staff: the badge), and **`insights_recent_visitors()`** (dropped and made again with `p_signed` and `p_search`: a signed-in client's name or email, or a website code; rows gain `seenAt`; the old six-argument call still works). Tests: `supabase/tests/live-now.test.ts`.

`20270105090000_website_codes.sql`: website codes get **6 characters** (`website_code(visitor)` = `refOf()`, 30 bits, about a billion, so two visitors kept at once almost never share one); existing visits' codes rewritten; `site_visits.ref` takes 6 or 4 characters; **`visit_by_ref()`** and **`website_ref()`** (replaced) find a 4-character code (sent before) as the start of a 6-character one. Tests: `supabase/tests/website-codes.test.ts`.

`20270103090000_insights_tool_visits.sql` (Insights Step 3.2, part 2): **`journey_extra_mask()`** knows `tool_used` and `pdf` (so `insights_visit_rows()` opens them); **`insights_journey()`** (replaced) adds `side.toolUsed` / `side.toolPdf`; **`insights_tool_visits(from, to, tool, step, limit, offset)`** (staff): the visits behind a tool's step (`opened`, `used`, `pdf`, `booked` = the tool's visits by visitors who booked then or later in the period), rows like `insights_visit_rows()`. Tests in the same file.

### Combos

`20261108090000_combos.sql`: `bookings.combo` (a combo booking's `{ consultations, form }` as it was when booked; the answers are in `details.answers`), readable like the booking's other details (team and the booking's client too); `offers.applies_to` (`all` / `singles` / `combos`, used when no consultations are picked; owners write it). The combos themselves live in the `services` content document (`docs/catalogs/SKILL.md` → Combos). Tests: `supabase/tests/combos.test.ts`.

### Extra questions

`20261112090000_booking_questions.sql`: `bookings.questions` (a single consultation's extra questions as they were when booked, a form list; the answers are in `details.answers`), readable like the booking's other details (the team and the booking's client). The questions themselves live in the `services` content document (`docs/catalogs/SKILL.md` → Extra questions). Tests: `supabase/tests/booking-questions.test.ts`.

### Subscriptions

`20261112100000_subscriptions.sql`: `subscription_plans` (owners only), `client_subscriptions` (by email, with a plan snapshot; the team and the client read them, the amount owners-only via `subscription_amounts()`), `subscription_events` (the team's changes), `bookings.subscription_id`/`subscription_line`/`plan_label` and `paid_by += 'subscription'`. The `check_subscription_credit()` trigger holds a credit per booking (locking the subscription). Functions for reading credits, the team's changes, the dashboard list and the sweep's expiry notices (`docs/subscriptions/SKILL.md`). Tests: `supabase/tests/subscriptions.test.ts`.

### Calendar

`20261109090000_calendar.sql`: `calendar_settings` (one row, backend only: "Also invite", other calendars read for busy times, Google's sync token and when it last read); `bookings.request_event_id` (a request's grey Google event, backend only) and `bookings.calendar_flag` (a session moved or deleted in Google Calendar, readable by the team); `dashboard_calendar(p_from, p_to)` (the Calendar page: at most 62 days, the Bookings page's rows left out, amounts for owners only); and live updates: triggers on `bookings` and `time_off` call `realtime.send()` with only the id and status on the private topic `dashboard:bookings`, which only the team may hear (a policy on `realtime.messages`). Tests: `supabase/tests/calendar.test.ts` (the test database stubs `realtime.send()` and `messages`).

### Lists at scale

Supabase's API returns at most **1,000 rows per request** (`max_rows` in `supabase/config.toml`, the hosted default too). Past that, a plain read is silently cut short. So a list that can grow is never read whole (`20261107120000_lists_at_scale.sql`; the Bookings page's page numbers: `20261107130000_bookings_page_numbers.sql`):

- **The database pages, searches, filters, sorts and adds up**, and returns one page (50 rows) with its totals:
  - `dashboard_bookings(tab, query, limit, offset)`: a tab in its order, or a search through every tab, with `total` for the page numbers. `dashboard_booking_counts()` gives each tab's count.
  - `dashboard_clients(query, sort, answer, type, limit, offset)`: everyone who booked, everyone the team added (profiles with `added_at`) and everyone given a plan, with sessions, paid (owners), Loyal, tags and their email answer (owners), and `total`. Someone with no bookings has 0 sessions, their profile's (else their plan's) name, number and language, and "since" when they were added. A search looks through every booking of theirs, their record and their plans' names (`20261215090000_clients.sql`).
  - `dashboard_reviews(tab, query, limit, offset)`, `dashboard_review_counts()`, and `move_approved_review(id, by)` (`20261116090000_dashboard_list_pagination.sql`): admins only (`is_admin()`), ordered by position on `approved` and newest first elsewhere, with atomic cross-page reordering.
  - `dashboard_offers(tab, query, limit, offset)`, `dashboard_offer_counts()`, and `offer_usage_for(ids)` (`20261116090000_dashboard_list_pagination.sql`): owners only, with usage totals computed per row so the Offers page never loads unbounded history.
  - `dashboard_campaigns(status, query, limit, offset)` and `dashboard_campaign_counts()` (`20261116090000_dashboard_list_pagination.sql`): owners only, newest first with status filter and counts; list rows leave out the (possibly large) `body` and `attachments`, which `loadCampaign()` fetches when a campaign is opened.
  - `dashboard_people(…)` and `dashboard_people_emails(…)`: who can be picked for a campaign, an offer or a tag (`marketing_people()`: booked, added clients, plan holders, subscribers, tagged); owners only.
  - `campaign_audience_summary(…)`: the editor's counts. `campaign_sends_page(…)` and `campaign_send_counts(…)`: a campaign's recipients and their counts. `subscribers_page(…)`: subscribers.
  - `offer_usage()`, `loyal_count()` and `client_tag_sizes()`: totals.
- **The backend's version (secret key only)**, one value or a few rows however many there are:
  - `campaign_audience_emails(campaign)`: everyone a campaign goes to, as one array. It uses the same rules as the editor's count (`campaign_group()` / `campaign_getting()`, with `loyal_email_set()`).
  - `offer_use_counts(ids, email)`: as `check_offer_limits()` counts.
  - `client_is_loyal(email)`.
- **Every dashboard function checks the caller** (`is_admin()`, or `is_owner()` where it touches emails or money) and gives the team no money or email answers, as the tables' own rules do. They are `security definer`, because a search touches columns the team can't read.
- **Search**: `pg_trgm` trigram indexes make "contains" searches fast at any size:
  - bookings: `booking_search_text(…)`, covering name, email, reference, our offer, the gateway's offer and code, and the phone's digits;
  - reviews: `review_search_text(…)`, covering name, text, town, email, social handle and consultation slug;
  - offers (name and code), campaigns (subject and kind), subscribers (email and name).
  - What's typed is matched literally (`contains_pattern()`). A phone typed with spaces or dashes matches its digits (`digits_pattern()`).
- **Small lists** (client tags) are read in full (`readAll()` in `src/lib/dashboard/paging.ts`).
- **Add a list?** Give it a paged function like these, never a plain `select` of a whole table. Test in `supabase/tests/lists-at-scale.test.ts` or `supabase/tests/dashboard-list-pagination.test.ts`.

## Sign-in (website)

The `/account/` page shows the sign-in card when signed out and the account when signed in (`docs/sections/account/SKILL.md`).
- **Email code:** `signInWithOtp({ email, options: { shouldCreateUser: true, data: { locale }, emailRedirectTo } })` emails a 6-digit code (`{{ .Token }}`). The page checks it with `verifyOtp({ type: "email" })`. No password, and it works across devices. The code length must stay **6**, which the page expects (`CODE_LENGTH`).
- **Sign in button in the email:** `{{ .RedirectTo }}#token_hash={{ .TokenHash }}`. `emailRedirectTo` is the account page the code was asked from (with `?next=`); it must match the Redirect URLs, or Supabase uses the Site URL instead. The page calls `verifyOtp({ token_hash, type: "email" })`.
- **No copy button in the email:** email apps strip scripts, so it couldn't copy. One tap selects the whole code (`user-select: all`), Gmail shows its own "Copy code", iPhones and Macs suggest the code above the keyboard (`autocomplete="one-time-code"`), and the site has "Paste code".
- **Google:** `signInWithOAuth({ provider: "google" })` returns to `/<lang>/account/` and keeps `?next=`. PKCE: supabase-js exchanges the `?code=` on return. If it comes back with `?error=` or a code that doesn't sign in, the page says "Signing in with Google didn't finish" with Supabase's reason under it (`problems.googleFailed`, `reason`). The usual causes are the hosted project's URL configuration (the site missing from Site URL / Redirect URLs, so Supabase sends people to the Site URL instead) and Google's consent screen in Testing (only listed test users can sign in).
- **The session** lives in this browser's storage (`sb-<ref>-auth-token`) and refreshes itself. Signing out clears it on this device.
- **`?next=`:** after sign-in, the visitor goes to `next` (our own paths only, `safeNext`). For example, "Save to my account" on a Kundli comes straight back to that chart.

## Backups

The free plan keeps no backups you can download. Production backs itself up (encrypted, every night and before each release: `docs/deployment/SKILL.md` → Backups and rollback). For test, take one before a migration that deletes anything (the owner, with the database password; Docker Desktop running):

```
mkdir -p ~/vidhilikhit-backups/<date> && cd ~/vidhilikhit-backups/<date>
npx supabase db dump --linked -f schema.sql
npx supabase db dump --linked --data-only --use-copy --schema public,auth,storage -f data.sql
```

Keep them outside the repo (they hold clients' details). Nothing is kept in Storage: session files go by email only.

## Applying migrations

Production gets them by itself when a release is merged into `production` (the pipeline backs up first; `docs/deployment/SKILL.md` → Releasing). For the test project, the owner runs these in their own terminal (they need the database password, which is never shared):

```
npx supabase link --project-ref jvafbdaadvygldiergic
npx supabase db push
```

Or paste the migration file into Dashboard → SQL Editor and run it once.

A new migration's name must sort after the newest one already in `supabase/migrations/` (some are dated ahead, so `supabase migration new` on an earlier day would sort before them: `db push` then refuses it, and test and production would apply them in different orders). Name it by hand, e.g. `20261111090000_<what>.sql`.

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
   - In Brevo: authenticate the domain `vidhilikhit.in` (Senders, domains & dedicated IPs → Domains; add the TXT and two DKIM CNAME records it shows, plus its DMARC TXT, where the domain's DNS lives: on 2026-11-06 its nameservers were GoDaddy's, `ns03/ns04.domaincontrol.com`, not Wix's). Until then, never send from an `@vidhilikhit.in` address: the domain publishes DMARC `p=quarantine`, so unauthenticated mail from it is quarantined or rejected after Brevo accepts it. Then add the sender `Vidhilikhit <no-reply@vidhilikhit.in>`. Under SMTP & API, generate an SMTP key (for Supabase) and an API key (for the backend).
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
   - `project_url` in the vault, the project's own address without a trailing slash, **before** `20261110090000_sweep_url.sql` is applied: `select vault.create_secret('https://<ref>.supabase.co', 'project_url');`. The sweep job calls `<project_url>/functions/v1/api/cron/sweep`, so each project (test and production) sweeps its own backend; without it the job's requests fail (Integrations → Cron shows them).

   All the steps are in `docs/booking-payments/SKILL.md` and the secrets list in `docs/backend/SKILL.md`.

## Storage

Kept small for the free plan's 1 GB (`docs/dashboard/SKILL.md`): files Siddhesh shares after a session are attached to the notes email and never stored. Campaigns use two buckets (`20261105130000_campaign_media.sql`): `campaign-images` (public; 1 MB, JPEG or PNG; owners add, see and remove; emails show the pictures by link, so they stay while their campaign exists; shrunk to about 150 KB in the browser) and `campaign-files` (private; 10 MB; PDF, JPEG, PNG, text; owners only; the backend reads them while the campaign goes out and deletes them when it's done or stopped). Both under `<campaign id>/`; the sweep removes what's no longer needed. The old `session-files` bucket (from `20261031210000_notes.sql`) has no policies since `20261105120000_notes_by_email.sql`, so nobody can upload to it or read it; empty and delete it in the Supabase dashboard (Storage → session-files → Delete bucket), since Supabase doesn't allow deleting stored files from SQL. The test database stubs `storage.buckets`, `storage.objects` and `storage.foldername()`, and checks the bucket stays closed.

## Still to come

- Nothing planned (hours, time off, the team, the content store, reviews, notes, the session emails and email marketing are done; Google Calendar deciding open times is a later idea).
