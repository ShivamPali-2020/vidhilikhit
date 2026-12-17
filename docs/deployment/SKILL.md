---
name: vidhilikhit-deployment
description: How Vidhilikhit is deployed - the test and production environments (branches, Cloudflare Workers, Supabase projects, Brevo, Google), the release pipeline, environment variables, headers and redirects, and the production set-up and go-live checklist.
---

# Deployment

Two environments, each with its own everything. Nothing is shared but the code.

| | Test | Production |
|---|---|---|
| Branch | `master` | `production` (releases only) |
| Website | Cloudflare Worker `vidhilikhit`, https://vidhilikhit.shivampali.workers.dev (noindex) | Worker `vidhilikhit-prod` (`wrangler.jsonc` → `env.production`), https://vidhilikhit.in |
| Backend and database | Supabase `vidhilikhit`, ref `jvafbdaadvygldiergic` (Mumbai) | Supabase `vidhilikhit-prod`, ref `phxxhjgznntrcbdqeeqr` (Mumbai; organisation of booking.vidhilikhit@gmail.com) |
| Payments | Cashfree **sandbox** | Cashfree **production** (Siddhesh's account) |
| Email | Brevo test account (the Yahoo sender) | Brevo account of booking.vidhilikhit@gmail.com, `no-reply@vidhilikhit.in` |
| Google | Sign-in and calendar clients pointing at the test project; a test calendar | Clients pointing at the production project; booking.vidhilikhit@gmail.com's calendar |
| Deploys | Website: Cloudflare builds every push. Function: `npm run functions:deploy` by hand | Everything by the pipeline when a release is merged: backup, migrations, function, website (Cloudflare builds branch `live`), health check |

Code: GitHub `ShivamPali-2020/vidhilikhit` (private). Everything is on free plans (docs/PLAN.md §17): Supabase allows two free projects, Workers Builds 3,000 build minutes a month, GitHub Actions 2,000 minutes a month for a private repo.

**Keeping them apart:**
- Your machine is always test: `.env.local` holds test values only, and `npx supabase link` stays on `jvafbdaadvygldiergic`. Never link the CLI to production (a `db push` would then go there). Production is changed only by the pipeline and in its own dashboards.
- Production backups without linking: `npx supabase db dump --project-ref <prod ref> -f schema.sql`, then `npx supabase db dump --project-ref <prod ref> --data-only --use-copy --schema public,auth,storage -f data.sql` (the production database password when asked; Docker Desktop running), into `~/vidhilikhit-backups/prod-<date>/`.
- No key, secret, webhook, deploy hook, VAPID pair or `cron_secret` is shared: each environment has its own. Test bookings use Cashfree's sandbox and a test calendar, so they never charge anyone or reach Siddhesh's calendar.

## Releasing (code freeze)

- `master` is where work lands and is tried on the test site. `production` only ever receives `master` through a pull request: never commit on it directly (GitHub's free plan can't enforce this on a private repo, so it's a rule).
- A freeze: only fixes go to `master`; when the test site is right, release it.

**A release:**
1. `npm run check` passes and the change works on the test site (with its migrations applied to test).
2. Open a pull request `master` → `production`. The **Production** checks run: `npm run check`, and "Migrations in this release", which lists the migrations the merge will apply and warns on any line that drops, deletes or renames. Read those warnings: a migration must keep working with the code that's live (add first, remove in a later release).
3. Merge. The pipeline (about 10 minutes), each step only if the one before passed: an encrypted backup → the migrations → the `api` function → the website (it pushes the commit to `live`; Cloudflare builds it, about 3 minutes) → the health check (the API's `/health`; the site built from this commit, as production, against the production Supabase; `/en/`, `/hi/`, `/mr/`, `/en/services/`, `robots.txt`, `sitemap.xml`). Database first, always: the new code expects the new columns, and the old code works with them.
4. GitHub emails the result (GitHub → Settings → Notifications → Actions: Email on, "Only notify for failed workflows" off, to hear about successes too). A failed step stops the rest; see Backups and rollback.
5. Tag it from GitHub's copy of `production`, since the local branch is usually behind: `git fetch origin && git tag v1.1.0 origin/production && git push origin v1.1.0` (the next number up). No workflow runs on a tag. `v1.0.0` is 2026-12-16's release (Insights tracking, UTM, Marketing, manual refunds, signed-in visits; merge `df2638a`).

**A hotfix during the freeze:** fix on `master`, check it on the test site, release as above.

### The pipeline (GitHub Actions)

| Workflow | When | What |
|---|---|---|
| `.github/workflows/check.yml` | push to `master`, pull requests (not into `production`) | `npm run check` |
| `.github/workflows/production.yml` | pull request into `production`; push to `production` | `npm run check`; the migrations the release applies (`scripts/migration-status.mjs`; fails if production has one the branch doesn't); on push: backup, `supabase db push`, `supabase functions deploy api`, push to `live`, `scripts/health-check.mjs` |
| `.github/workflows/production-backup.yml` | every night 02:00 IST (kept 30 days), each release (90 days), by hand | encrypted dump of production's roles, schema and data, as a run artifact |

Repository → Settings → Secrets and variables → Actions:
- secret `SUPABASE_ACCESS_TOKEN`: Supabase → Account → Access Tokens (name it "GitHub Actions").
- secret `PROD_SUPABASE_DB_PASSWORD`: the production database password.
- secret `PROD_BACKUP_PASSPHRASE`: a long random passphrase that encrypts the backups. Keep a copy in the password manager: without it no backup can be opened.
- variable `PROD_SUPABASE_PROJECT_REF`: the production project's ref (not a secret).
- variable `PROD_SITE_URL`: the site the health check opens: empty until the Worker has a domain, `https://new.vidhilikhit.in` for the rehearsal, then `https://vidhilikhit.in`.

Make the Supabase access token in the **production** Supabase account (booking.vidhilikhit@gmail.com), so it can reach production only, never test.

**The `live` branch.** Cloudflare's Workers Builds builds `vidhilikhit-prod` from `live`, not from `production`: if it watched `production` it would build at the moment of the merge, before the migrations. The pipeline moves `live` (fast-forward only, so re-running an old run can't bring old code back) once the database and function are done, and the dashboard's Publish rebuilds `live` as it is (its deploy hook). Never push to `live` by hand.

## Backups and rollback

- **Backups:** Actions → a **Production backup** run (nightly or a release's) → Artifacts → download the `.tar.gz.enc`. Open it in your own terminal: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in <file> | tar -xz` (asks for the passphrase). It holds `roles.sql`, `schema.sql` and `data.sql`, with every client's details: keep it in `~/vidhilikhit-backups/`, never in the repo or chat. Artifacts count against GitHub's free 500 MB; the database is a few MB.
- **Website:** Cloudflare → Workers & Pages → `vidhilikhit-prod` → Deployments → an earlier version → **Rollback**: instant, and the next release replaces it.
- **Code (function and website):** a pull request into `production` that reverts the release (`git revert -m 1 <merge commit>` on a branch from `production`, then merge it back into `master` too). It runs the whole pipeline.
- **Database:** a migration is never undone; a problem is fixed with a new migration in a release. Restoring a backup is the last resort, for lost data: into a new Supabase project (Supabase's guide "Restore from a dump": `roles.sql`, then `schema.sql`, then `data.sql` with `session_replication_role = replica`), never over the live one without a plan.
- **A failed release** stops at the failed step and nothing after it runs: a failed backup or migration leaves the old function and site live (a migration that half-applied is rolled back by Postgres, each file runs in one transaction); a failed function deploy leaves the old site; a failed health check means everything is deployed, so look at what it names and roll back the website if clients are affected.

## Monitoring (UptimeRobot)

UptimeRobot's free plan watches production from outside. Its terms allow commercial use (since May 2026). It gives 50 monitors, checks every 5 minutes, HTTP and keyword monitors, and 1 status page. It has no heartbeat or cron monitors and no extra login seats. The release pipeline's health check tells you a release went out; UptimeRobot tells you when something breaks between releases.

The backend gives it `GET /api/health/deep` (docs/backend/SKILL.md → Routes): 200 when the database answers and the 5-minute sweep finished in the last 15 minutes, 503 otherwise. The sweep writes a heartbeat (`job_heartbeats`) each time it finishes, so a stopped `booking-sweep` job, a missing `cron_secret` or `project_url`, or a broken function all show up as `sweep: "late"`. That covers the cron job a heartbeat monitor would watch, which the free plan lacks. The body says which check failed:
`{ ok, checks: { database: "ok" | "down" | "not_configured", sweep: "ok" | "late" | "not_started" | "unknown" }, sweepRanAt }`.

**Monitors** (UptimeRobot → New monitor, 5-minute interval):

| Name | Type | URL | Down when |
|---|---|---|---|
| Website | Keyword, "exists", `Vidhilikhit` | `https://vidhilikhit.in/en/` | not 200, or the word is missing (a blank or parked page) |
| Booking API | HTTP(s) | `https://phxxhjgznntrcbdqeeqr.supabase.co/functions/v1/api/health/deep` | not 2xx: database down or sweep late |
| Test API (optional) | HTTP(s) | `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api/health/deep` | the same, on test |

Test has no pg_cron, so its sweep never runs and reports `not_started`, which counts as healthy. Only a sweep that ran and then stopped is "late".

**Set-up (once):**
1. Sign up at uptimerobot.com with **booking.vidhilikhit@gmail.com**, like the other production accounts. The free plan has no second login, so keep the password in the password manager both of you use.
2. Create the monitors above. Alerts go to the account's email by default; add Siddhesh's phone through the UptimeRobot mobile app if he wants push alerts.
3. Optional: Status pages → a public page with Website and Booking API (an `stats.uptimerobot.com/...` address; the free plan can't use a custom domain). Don't link it from the site.
4. **Database first:** the Booking API monitor needs `20261123090000_job_heartbeats.sql` and the function that writes the heartbeat. Both go out with the next release. Until then `/health/deep` answers 404 (old function) or 503 `database: "down"` (no table).

When it alerts: open the URL in a browser and read `checks`. `database: "down"` → Supabase status and the project's logs. `sweep: "late"` → Integrations → Cron → `booking-sweep` runs, and `select * from net._http_response order by created desc limit 5` in the SQL Editor. Website down → Cloudflare → `vidhilikhit-prod` → Deployments (roll back if a build broke it).

### Reading production logs (Log Query)

Supabase's free plan measures two log meters per organisation:
- **Log Ingestion:** what the project writes, 1 GB a month.
- **Log Query:** how much log data is read, 100 GB a month.

Every read counts: Studio (Logs Explorer, Edge Function logs and invocations, Reports, the project home charts), the Management API, the CLI, and MCP or AI tools. Each read scans the data again, so opening the same logs ten times costs ten times as much.

On 2026-12-16 production stood at 76.1 / 100 GB after 25 days, but only 0.08 GB ingested. Nothing in the code or the workflows reads logs: the backup only dumps the database, and a release only pushes migrations and deploys the function. So the reads came from people or tools. Writing fewer logs won't lower this meter.

Supabase tracks the meter but doesn't enforce it yet. Once it does, every consequence it describes is about logs:
- **Over once:** the next month allows 10 log queries a minute and keeps 1 hour of logs.
- **Over again in the following month:** log access in Studio and the API is cut off for the month after.

To keep it low:
- **Debug on test.** It's in the developer's own organisation with its own allowance. Read production's logs only for a problem that happens only there.
- **Close production Studio tabs** when done, especially Logs and Edge Functions. Don't leave them open in the background.
- **In Logs Explorer, pick the shortest time range and filter in the query** (`where`). Filtering afterwards doesn't undo what was scanned. A 1-day range reads about 7 times less than a 7-day one.
- **Never connect MCP or AI tools to the production account**, just as the CLI is never linked to it.
- **Check without logs:** UptimeRobot for health, payment failures in the SQL report (`docs/dashboard/insights-queries.sql`, B19), and later Insights.

If the meter climbs:
- **Organisation → Usage → Log Query by day:** spikes on days someone used Studio point to open tabs; a steady climb every day points to something automatic.
- **Account → Access Tokens:** revoke any you don't recognise. Keep the one the workflows use (`SUPABASE_ACCESS_TOKEN`).

Details: [Manage Logs Query usage](https://supabase.com/docs/guides/platform/manage-your-usage/logs-query).

## Website (Cloudflare)

- `wrangler.jsonc`: the site's files plus a tiny Worker (`main: src/worker/index.ts`) that runs first only for `/e` (`assets.run_worker_first: ["/e"]`; everything else is served as files without running it). It takes the website's visit beacons, drops robots and data centres, adds the city and forwards them to the backend's `/api/e` without the IP (`vars.EVENTS_URL`: the test project's function at the top level, production's under `env.production`). The top-level `name` **must** stay `vidhilikhit` (the test Worker), `env.production.name` `vidhilikhit-prod` (with `workers_dev` and preview URLs off, so production is only on vidhilikhit.in). `html_handling: auto-trailing-slash`, `not_found_handling: 404-page`.
- `public/_headers`: security headers (framing only by the site itself, `SAMEORIGIN` + `frame-ancestors 'self'`, because the dashboard's page editor shows the real page in a frame; the `Permissions-Policy` blocks the microphone except on `/dashboard/*`, for voice typing), long caching for `/_next/static/*`, a day for `/brand/*`, `/images/*`, `/og/*`, a week for `/data/*` (the birth-place lists; rename them `places-v3` if their format changes), a day for `/app/*` (app icons), and never for `/sw.js` (the app's service worker must always be the newest). `/_redirects` (from `src/config/redirects.txt` plus the retired Rashifal years, `src/app/%5Fredirects/route.ts`): 301s from the old Wix URLs (checked with `npm run preview`).
- Local check exactly as Cloudflare serves it: `npm run preview` → http://localhost:8787.
- **Database first.** When a change adds a migration, apply it before deploying the site or the function (test: `npx supabase db push`, docs/supabase/SKILL.md; production: Releasing), and before trying it on `npm run dev`. The website reads the new columns straight away; on the old schema the account page can't load ("Couldn't load your account").

### Automatic deploys (Workers Builds)

Cloudflare → Workers & Pages → the Worker → Settings → Builds → Connect → GitHub (only this repo):

| | `vidhilikhit` (test) | `vidhilikhit-prod` |
|---|---|---|
| Branch | `master` | `live` (moved by the pipeline, see above) |
| Build command | `npm run build` | `npm run build` |
| Deploy command | `npx wrangler deploy` | `npx wrangler deploy --env production` |
| Builds for non-production branches | off | **off** (else other branches build with production's variables) |
| Build variables | the test values (below) | the production values (below) |

`npm run build` first runs `scripts/content.mjs pull`: the content published from that environment's dashboard, fetched with its publishable key. If Supabase can't be reached there, the build stops and the live site keeps its last version.

### Publishing from the dashboard (deploy hook)

The dashboard's **Publish** makes saved drafts live and rebuilds the site with them (about two minutes; the dashboard follows `/build-info.json` until the new content is there). Per environment:
1. Cloudflare → Workers & Pages → the Worker → Settings → Builds → **Deploy Hooks** → name "Dashboard publish", its branch (`master` / `live`) → Create, and copy the URL.
2. That project's Supabase → Edge Functions → Secrets: `DEPLOY_HOOK_URL` = that URL (it's a secret: anyone with it can start builds). The sweep also uses it for the daily rebuild at 00:05 IST (docs/seo/SKILL.md → Fresh every day).

Without it, Publish still makes the content live for the backend (prices), and the dashboard says the site can't rebuild by itself; the next push to the branch picks the content up.

### Manual deploy

`npx wrangler login` (once, in your own terminal), then `npm run build && npm run deploy` (test). Production is deployed only by its pipeline.

## Environment variables

`NEXT_PUBLIC_*` values are public (they ship to the browser). Template: `.env.example`; local values: `.env.local` (git-ignored, test values).

| Variable | Test | Production |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://vidhilikhit.shivampali.workers.dev` | `https://vidhilikhit.in` |
| `NEXT_PUBLIC_SITE_ENV` | `preview` → noindex + `robots.txt` blocks all | `production` |
| `NEXT_PUBLIC_ONLINE_BOOKING` | empty (online) | `off` (WhatsApp). Only the default until an owner first chooses in Settings → **How clients book** and publishes; from then the published choice decides and this does nothing |
| `NEXT_PUBLIC_INSIGHTS` | empty (shown) | empty (shown). Set `off` to hide the dashboard's Insights menu and page again; tracking still runs |
| `NEXT_PUBLIC_SUPABASE_URL` / `_PUBLISHABLE_KEY` | test project | production project |
| `NEXT_PUBLIC_API_URL` | `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api` | `https://<prod ref>.supabase.co/functions/v1/api` |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `_BING_SITE_VERIFICATION` | empty | the `content` of the Search Console / Bing meta tag (optional: verifying by DNS needs neither) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | test pair's public key | production pair's public key (`node scripts/vapid-keys.mjs prod`, docs/app/SKILL.md). Empty: notifications off |

Secrets live only in each project's Supabase secrets, never in `.env*` files that ship, never in chat. To set several at once, put them in a file **outside the repo** and run `npx supabase secrets set --env-file <file> --project-ref <ref>`, then delete the file. The full list is in `docs/backend/SKILL.md`.

## Production set-up (once)

Use one Google account for the business, **booking.vidhilikhit@gmail.com**: 2-Step Verification on, Siddhesh's phone as recovery. It owns production's Brevo, Google Cloud projects and booking calendar; add the developer's own account as a second owner wherever offered (Google Cloud IAM, Supabase organisation, Cloudflare members), so neither person can be locked out. Test stops using that calendar before production connects it (test connected it on 2026-11-07):
- a Google account for test that isn't the booking one (the developer's own Gmail since 2026-11-08), with its own Google Cloud project "Vidhilikhit Calendar Test" (Calendar API; Branding on the workers.dev site, authorized domains `shivampali.workers.dev` and `jvafbdaadvygldiergic.supabase.co`; scopes `calendar.events` and `calendar.freebusy`; In production; a Web client with redirect `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api/google/callback`) whose ID and secret replace test's `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. booking.vidhilikhit@gmail.com's calendar project then serves production only;
- test dashboard → Calendar settings: empty "Also invite" and the other calendars read for busy times, then **Disconnect** and **Connect** the test account;
- in booking.vidhilikhit@gmail.com's Google Calendar, delete what testing left: sessions, grey "Requested" events and busy events made in the dashboard ("Don't send" when Google offers to email guests). Production would otherwise count the busy events as busy times.


1. **Branch:** `git switch -c production master && git push -u origin production`.
2. **Supabase:** new project `vidhilikhit-prod`, region Mumbai, a strong database password kept in a password manager (it's `PROD_SUPABASE_DB_PASSWORD`). In the SQL Editor (a new `cron_secret`, not test's):
   `select vault.create_secret('<random>', 'cron_secret');` and `select vault.create_secret('https://<prod ref>.supabase.co', 'project_url');`
3. **GitHub:** the secrets and `PROD_SUPABASE_PROJECT_REF` under "The pipeline" (`PROD_SITE_URL` stays empty), then the first release: a pull request `master` → `production`, merged. On the empty database it applies every migration, deploys the function and creates `live`; the health check opens only the API. Then the first owner, in the SQL Editor: `insert into public.admin_emails (email, is_owner) values ('<owner email>', true);` (docs/supabase/SKILL.md → Roles).
4. **Domain on Cloudflare:** on 2026-11-07 vidhilikhit.in (registrar GoDaddy, renews 2027-03-23) used Cloudflare's nameservers (`dax`/`diana.ns.cloudflare.com`) in the developer's own Cloudflare account and showed only a parked page (`/lander`; the Wix site is gone; no MX records, a DMARC `p=quarantine` TXT). It moves to the production Cloudflare account (booking.vidhilikhit@gmail.com, Free plan), because the Workers' custom domains need the domain in the same account as `vidhilikhit-prod`:
   - old account → the domain → DNS → Records → Export (keep the file);
   - new account → Add a domain → `vidhilikhit.in` → Free → check the imported records against the export → note the two nameservers it gives;
   - GoDaddy → the domain → Nameservers → Change → those two. When the new account says **Active** (minutes to a day), remove the domain from the old account. The parked page stays up meanwhile; test (workers.dev) isn't touched;
   - SSL/TLS: Edge Certificates → Always Use HTTPS on, Minimum TLS 1.2, Automatic HTTPS Rewrites on (the certificate itself is free and automatic); DNS → Settings → DNSSEC on, then the DS record at GoDaddy. HSTS (6 months, no preload) only after launch is stable;
   - members: add the developer's own account (Manage Account → Members).
   - Done 2026-11-10: the production account's nameservers are `adele`/`tadeo.ns.cloudflare.com`. Only `_dmarc` was carried over; GoDaddy's ad-parking A records, `www` and `_domainconnect` were dropped (the domain shows nothing until launch), and `preview.vidhilikhit.in` (the test Worker's custom domain in the developer's account) ended with the move: test is only on workers.dev.
5. **Email:**
   - Cloudflare → Email → Email Routing (free): `hello@vidhilikhit.in` → booking.vidhilikhit@gmail.com (verify the Gmail). It adds the MX records and an SPF TXT; a domain has one SPF record only, so anything Brevo asks to add to SPF goes into that same record.
   - **Brevo** (new account, booking.vidhilikhit@gmail.com, free: 300 emails a day): authenticate `vidhilikhit.in` (its TXT, DKIM CNAMEs, DNS only, not proxied; keep the existing DMARC), sender `Vidhilikhit <no-reply@vidhilikhit.in>`, an SMTP key and an API key. Once the sender is verified, set the function secrets `BREVO_API_KEY` and `EMAIL_FROM=Vidhilikhit <no-reply@vidhilikhit.in>` (until then the backend sends no email). Supabase (production) → Authentication: SMTP (docs/supabase/SKILL.md step 3), templates (step 4), email code (step 2), URL configuration: Site URL `https://vidhilikhit.in`, Redirect URLs `https://vidhilikhit.in/**`.
6. **Google Cloud** (booking.vidhilikhit@gmail.com):
   - Sign-in: a project "Vidhilikhit Sign-in", OAuth Web client, JavaScript origin `https://vidhilikhit.in`, redirect `https://<prod ref>.supabase.co/auth/v1/callback`; Branding: home, privacy and terms on vidhilikhit.in, authorized domains `vidhilikhit.in` and `<prod ref>.supabase.co`; **In production**. Paste the ID and secret into Supabase → Authentication → Providers → Google.
   - Calendar: in the calendar project, a second Web client with redirect `https://<prod ref>.supabase.co/functions/v1/api/google/callback`; add `<prod ref>.supabase.co` and `vidhilikhit.in` to its authorized domains.
7. **Function secrets** (one file outside the repo, `npx supabase secrets set --env-file … --project-ref <prod ref>`, then delete it): `ALLOWED_ORIGINS=https://vidhilikhit.in`, `SITE_URL=https://vidhilikhit.in`, `BREVO_API_KEY` and `EMAIL_FROM` (step 5), optionally `MARKETING_FROM`, `PAYMENT_PROVIDER=cashfree`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_ENV=production`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (the production calendar client), a new `GOOGLE_TOKEN_KEY` and `CRON_SECRET` (= the vault's `cron_secret`), `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (`node scripts/vapid-keys.mjs prod`). `DEPLOY_HOOK_URL` after step 9.
8. **Cashfree** (production). Until a gateway's keys are set, only new online bookings and payment links are off (`payable` in `booking-service.ts`, 503 `not_configured`); the dashboard's bookings made by hand, Google Calendar, the status page and the sweep work (until 2026-11-11 the whole booking side and the sweep answered 503 without keys).
   Cashfree: webhook `https://<prod ref>.supabase.co/functions/v1/api/webhooks/cashfree`, version **2025-01-01**, events payment success, failed, user dropped, refund (and auto refund); whitelist `vidhilikhit.in`.
   **PhonePe** (when its account is approved; docs/booking-payments/SKILL.md → PhonePe): `npx supabase db push` first (`20261127090000_phonepe.sql`; the pipeline does it on release). Secrets `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION`, `PHONEPE_ENV=production`, `PHONEPE_WEBHOOK_USERNAME`, `PHONEPE_WEBHOOK_PASSWORD` (generated into `~/vidhilikhit-secrets.env`, never pasted in chat). PhonePe Business dashboard → Developer Settings → Webhook: URL `https://<prod ref>.supabase.co/functions/v1/api/webhooks/phonepe`, the same user name and password, events order completed, order failed, refund completed, refund failed. Then Settings → Gateway status shows PhonePe Up / Live, then Online payments → PhonePe; a ₹1 real payment (a private code leaving ₹1), refunded, before telling clients. **Live on production** (confirmed 2026-12-17: Gateway status shows PhonePe Up and in use). **The test project has no PhonePe keys, on purpose:** PhonePe gave this account no UAT (sandbox) access, so test uses Cashfree or WhatsApp, PhonePe's code is checked by `phonepe.test.ts` against the fake, and a change to it is proven with a ₹1 payment and refund on production.
9. **Cloudflare Worker** (the production account): Workers & Pages → Create → Import a repository → this repo (authorise Cloudflare's GitHub app for it), name `vidhilikhit-prod`, branch `live`, the settings in the table above, the production build variables with `NEXT_PUBLIC_ONLINE_BOOKING=off` (`on` only once Cashfree's live keys work). Then its deploy hook (branch `live`) → `DEPLOY_HOOK_URL` in production's secrets. Turn **off** "Block AI crawlers" for the domain.
10. **Rehearsal on `new.vidhilikhit.in`:** Worker `vidhilikhit-prod` → Settings → Domains & Routes → Add custom domain `new.vidhilikhit.in`; GitHub variable `PROD_SITE_URL` = `https://new.vidhilikhit.in`; Deployments → Retry build (or the next release). For the rehearsal only, add `https://new.vidhilikhit.in` to `ALLOWED_ORIGINS` (comma-separated), Supabase Redirect URLs (`https://new.vidhilikhit.in/**`), the sign-in client's JavaScript origins and Cashfree's whitelist. Siddhesh sets up the production dashboard there (owner, team, hours, prices, reviews, calendar); once Cashfree's live keys are in, one real ₹1 payment (a private code that leaves ₹1), confirmed and then cancelled with a refund. Links in emails already point at vidhilikhit.in (`SITE_URL`), so they open the parked page until launch.
11. **Launch:** add custom domains `vidhilikhit.in` and `www.vidhilikhit.in` to `vidhilikhit-prod` (they replace the parked page's records), a Redirect Rule `www.vidhilikhit.in/*` → `https://vidhilikhit.in/${1}` (301), `PROD_SITE_URL` = `https://vidhilikhit.in`. Then remove `new.vidhilikhit.in` everywhere step 10 added it. Online booking stays `off` (WhatsApp booking) until Cashfree's KYC is approved and the ₹1 payment works; then Settings → **How clients book** → Online with Cashfree → Publish.

## Go-live checklist

Launched 2026-11-11 on vidhilikhit.in with WhatsApp booking (`NEXT_PUBLIC_ONLINE_BOOKING=off`), `PROD_SITE_URL=https://vidhilikhit.in`. Search Console (domain property, DNS TXT, kept permanently) and Bing (imported from Search Console) set up the same day; the sitemap read 216 pages. Siddhesh's production dashboard set-up done, and `new.vidhilikhit.in` retired (Worker domain and its DNS record, `ALLOWED_ORIGINS` = `https://vidhilikhit.in`, Supabase Redirect URLs, the sign-in client's JavaScript origins) on 2026-11-11. Still to do: Cashfree (step 8; its whitelist is `vidhilikhit.in` only), then the ₹1 payment on vidhilikhit.in and online booking on.

- [ ] Steps 1–11 above.
- [ ] Siddhesh signs in on vidhilikhit.in/dashboard/ (owner), connects booking.vidhilikhit@gmail.com's calendar, adds the team, sets weekly hours and time off, checks consultations and prices, brings in the reviews ("Bring them here"). Nothing from the test dashboard carries over.
- [ ] Sign in with an email code and with Google; the welcome email arrives from `no-reply@vidhilikhit.in`.
- [ ] Online booking: the rehearsal's ₹1 payment, confirmed and cancelled with a refund, before turning it on.
- [ ] The sweep runs every 5 minutes (Integrations → Cron → `booking-sweep` succeeding).
- [ ] UptimeRobot watches the website and `/api/health/deep` (Monitoring), and its alerts reach booking.vidhilikhit@gmail.com.
- [ ] Notifications on a phone (the installed app).
- [ ] `src/config/redirects.txt` (`/_redirects`) checked against the Wix sitemap (301s), `/sitemap.xml` and `/robots.txt` on the real domain.
- [ ] Google Search Console (domain property, verified by DNS) + Bing Webmaster Tools: submit `/sitemap.xml`, request indexing of `/en/`, `/hi/`, `/mr/`.
- [ ] Google Business Profile "Vidhilikhit by Nakshatra Astrology" (Pusad) with the site link; social profiles in `siteConfig.social`.
- [ ] Marketing emails: optionally `MARKETING_FROM` and `MARKETING_DAILY_LIMIT` (default 200, under Brevo's 300 a day, which sign-in and booking emails share).
- [x] Daily rebuild at 00:05 IST: the sweep calls the deploy hook once a day (`DEPLOY_HOOK_URL` must be set in each environment), and IndexNow is told about each production build (docs/seo/SKILL.md → Fresh every day).
