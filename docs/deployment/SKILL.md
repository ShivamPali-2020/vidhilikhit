---
name: vidhilikhit-deployment
description: How Vidhilikhit is deployed — the test and production environments (branches, Cloudflare Workers, Supabase projects, Brevo, Google), the release pipeline, environment variables, headers and redirects, and the production set-up and go-live checklist.
---

# Deployment

Two environments, each with its own everything. Nothing is shared but the code.

| | Test | Production |
|---|---|---|
| Branch | `master` | `production` (releases only) |
| Website | Cloudflare Worker `vidhilikhit`, https://vidhilikhit.shivampali.workers.dev (noindex) | Worker `vidhilikhit-prod` (`wrangler.jsonc` → `env.production`), https://vidhilikhit.in |
| Backend and database | Supabase `vidhilikhit`, ref `jvafbdaadvygldiergic` (Mumbai) | Supabase `vidhilikhit-prod` (Mumbai), its own ref |
| Payments | Cashfree **sandbox** | Cashfree **production** (Siddhesh's account) |
| Email | Brevo test account (the Yahoo sender) | Brevo account of booking.vidhilikhit@gmail.com, `no-reply@vidhilikhit.in` |
| Google | Sign-in and calendar clients pointing at the test project; a test calendar | Clients pointing at the production project; booking.vidhilikhit@gmail.com's calendar |
| Deploys | Website: Cloudflare builds every push. Function: `npm run functions:deploy` by hand | Website: Cloudflare builds `production`. Function: the pipeline. Migrations: the pipeline's button |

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
2. If the release has new migrations (`supabase/migrations/` changed since the last release): take a production backup ("Keeping them apart" above), then Actions → **Production database** → Run workflow, branch `master`, type `apply`. Database first, always: the new code expects the new columns, and the old code works with them.
3. Open a pull request `master` → `production`. The **Production** checks run: `npm run check`, and "Production database is up to date" (fails while a migration isn't applied: step 2).
4. Merge. The pipeline deploys the `api` function to production, and Cloudflare builds and deploys the website (about 3 minutes).
5. Tag it: `git tag v1.0.0 production && git push origin v1.0.0`. To go back, open a pull request that reverts the merge (`git revert -m 1 <merge commit>`); a migration is never rolled back, only followed by a new one.

**A hotfix during the freeze:** fix on `master`, check it on the test site, release as above.

### The pipeline (GitHub Actions)

| Workflow | When | What |
|---|---|---|
| `.github/workflows/check.yml` | push to `master`, pull requests (not into `production`) | `npm run check` |
| `.github/workflows/production.yml` | pull request into `production`; push to `production` | `npm run check`; the production database has every migration in the branch (none missing, none extra); on push, `supabase functions deploy api` to production |
| `.github/workflows/production-database.yml` | by hand, typing `apply` | `supabase db push` to production, with the migration list before and after |

Repository → Settings → Secrets and variables → Actions:
- secret `SUPABASE_ACCESS_TOKEN`: Supabase → Account → Access Tokens (name it "GitHub Actions").
- secret `PROD_SUPABASE_DB_PASSWORD`: the production database password.
- variable `PROD_SUPABASE_PROJECT_REF`: the production project's ref (not a secret).

The website isn't deployed by Actions: Cloudflare's Workers Builds watches the branch, and the dashboard's Publish needs its deploy hook.

## Website (Cloudflare)

- `wrangler.jsonc`: assets-only Worker; the top-level `name` **must** stay `vidhilikhit` (the test Worker), `env.production.name` `vidhilikhit-prod` (with `workers_dev` and preview URLs off, so production is only on vidhilikhit.in). `html_handling: auto-trailing-slash`, `not_found_handling: 404-page`.
- `public/_headers`: security headers (framing only by the site itself, `SAMEORIGIN` + `frame-ancestors 'self'`, because the dashboard's page editor shows the real page in a frame; the `Permissions-Policy` blocks the microphone except on `/dashboard/*`, for voice typing), long caching for `/_next/static/*`, a day for `/brand/*`, `/images/*`, `/og/*`, a week for `/data/*` (the birth-place lists; rename them `places-v3` if their format changes), a day for `/app/*` (app icons), and never for `/sw.js` (the app's service worker must always be the newest). `public/_redirects`: 301s from the old Wix URLs (checked with `npm run preview`).
- Local check exactly as Cloudflare serves it: `npm run preview` → http://localhost:8787.
- **Database first.** When a change adds a migration, apply it before deploying the site or the function (test: `npx supabase db push`, docs/supabase/SKILL.md; production: Releasing), and before trying it on `npm run dev`. The website reads the new columns straight away; on the old schema the account page can't load ("Couldn't load your account").

### Automatic deploys (Workers Builds)

Cloudflare → Workers & Pages → the Worker → Settings → Builds → Connect → GitHub (only this repo):

| | `vidhilikhit` (test) | `vidhilikhit-prod` |
|---|---|---|
| Branch | `master` | `production` |
| Build command | `npm run build` | `npm run build` |
| Deploy command | `npx wrangler deploy` | `npx wrangler deploy --env production` |
| Builds for non-production branches | off | **off** (else other branches build with production's variables) |
| Build variables | the test values (below) | the production values (below) |

`npm run build` first runs `scripts/content.mjs pull`: the content published from that environment's dashboard, fetched with its publishable key. If Supabase can't be reached there, the build stops and the live site keeps its last version.

### Publishing from the dashboard (deploy hook)

The dashboard's **Publish** makes saved drafts live and rebuilds the site with them (about two minutes; the dashboard follows `/build-info.json` until the new content is there). Per environment:
1. Cloudflare → Workers & Pages → the Worker → Settings → Builds → **Deploy Hooks** → name "Dashboard publish", its branch (`master` / `production`) → Create, and copy the URL.
2. That project's Supabase → Edge Functions → Secrets: `DEPLOY_HOOK_URL` = that URL (it's a secret: anyone with it can start builds).

Without it, Publish still makes the content live for the backend (prices), and the dashboard says the site can't rebuild by itself; the next push to the branch picks the content up.

### Manual deploy

`npx wrangler login` (once, in your own terminal), then `npm run build && npm run deploy` (test). Production is deployed only by its pipeline.

## Environment variables

`NEXT_PUBLIC_*` values are public (they ship to the browser). Template: `.env.example`; local values: `.env.local` (git-ignored, test values).

| Variable | Test | Production |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://vidhilikhit.shivampali.workers.dev` | `https://vidhilikhit.in` |
| `NEXT_PUBLIC_SITE_ENV` | `preview` → noindex + `robots.txt` blocks all | `production` |
| `NEXT_PUBLIC_ONLINE_BOOKING` | empty (on) | `off` until Cashfree's live keys are tested, then `on` (a rebuild, no code change) |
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
3. **GitHub:** the secrets and variable under "The pipeline", then Actions → **Production database** → `apply` (every migration, on an empty database). Then the first owner, in the SQL Editor: `insert into public.admin_emails (email, is_owner) values ('<owner email>', true);` (docs/supabase/SKILL.md → Roles).
4. **Domain on Cloudflare:** on 2026-11-07 vidhilikhit.in (registrar GoDaddy, renews 2027-03-23) already used Cloudflare's nameservers (`dax`/`diana.ns.cloudflare.com`) and showed only a parked page (`/lander`; the Wix site is gone; no MX records, a DMARC `p=quarantine` TXT). Make sure the domain is in **this** Cloudflare account (Websites list); if it's in another one (Siddhesh's), either add the developer as a member there or move it (Add a domain here, then change the nameservers at GoDaddy to the new pair). The Workers' custom domains need the domain in the same account as `vidhilikhit-prod`.
5. **Brevo** (new account, booking.vidhilikhit@gmail.com): authenticate `vidhilikhit.in` (its TXT, DKIM CNAMEs and DMARC, now in Cloudflare DNS), sender `Vidhilikhit <no-reply@vidhilikhit.in>`, an SMTP key and an API key. Supabase (production) → Authentication: SMTP (docs/supabase/SKILL.md step 3), templates (step 4), email code (step 2), URL configuration: Site URL `https://vidhilikhit.in`, Redirect URLs `https://vidhilikhit.in/**`.
6. **Google Cloud** (booking.vidhilikhit@gmail.com):
   - Sign-in: a project "Vidhilikhit Sign-in", OAuth Web client, JavaScript origin `https://vidhilikhit.in`, redirect `https://<prod ref>.supabase.co/auth/v1/callback`; Branding: home, privacy and terms on vidhilikhit.in, authorized domains `vidhilikhit.in` and `<prod ref>.supabase.co`; **In production**. Paste the ID and secret into Supabase → Authentication → Providers → Google.
   - Calendar: in the calendar project, a second Web client with redirect `https://<prod ref>.supabase.co/functions/v1/api/google/callback`; add `<prod ref>.supabase.co` and `vidhilikhit.in` to its authorized domains.
7. **Function secrets** (one file outside the repo, `npx supabase secrets set --env-file … --project-ref <prod ref>`, then delete it): `ALLOWED_ORIGINS=https://vidhilikhit.in`, `SITE_URL=https://vidhilikhit.in`, `BREVO_API_KEY`, `EMAIL_FROM=Vidhilikhit <no-reply@vidhilikhit.in>`, optionally `MARKETING_FROM`, `PAYMENT_PROVIDER=cashfree`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_ENV=production`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (the production calendar client), a new `GOOGLE_TOKEN_KEY` and `CRON_SECRET` (= the vault's `cron_secret`), `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (`node scripts/vapid-keys.mjs prod`). `DEPLOY_HOOK_URL` after step 9.
8. **Cashfree** (production): webhook `https://<prod ref>.supabase.co/functions/v1/api/webhooks/cashfree`, version **2025-01-01**, events payment success, failed, user dropped, refund (and auto refund); whitelist `vidhilikhit.in`.
9. **Cloudflare Worker:** Workers & Pages → Create → Import a repository → this repo, name `vidhilikhit-prod`, the settings in the table above, the production build variables with `NEXT_PUBLIC_ONLINE_BOOKING=off` (`on` for the rehearsal's payment test). Then its deploy hook (branch `production`) → `DEPLOY_HOOK_URL` in production's secrets. Turn **off** "Block AI crawlers" for the domain.
10. **Rehearsal on `new.vidhilikhit.in`:** merge the first release pull request (`master` → `production`). Worker `vidhilikhit-prod` → Settings → Domains & Routes → Add custom domain `new.vidhilikhit.in`. For the rehearsal only, add `https://new.vidhilikhit.in` to `ALLOWED_ORIGINS` (comma-separated), Supabase Redirect URLs (`https://new.vidhilikhit.in/**`), the sign-in client's JavaScript origins and Cashfree's whitelist. Siddhesh sets up the production dashboard there (owner, team, hours, prices, reviews, calendar); one real ₹1 payment (a private code that leaves ₹1), confirmed and then cancelled with a refund. Links in emails already point at vidhilikhit.in (`SITE_URL`), so they open the parked page until launch.
11. **Launch:** add custom domains `vidhilikhit.in` and `www.vidhilikhit.in` to `vidhilikhit-prod` (they replace the parked page's records), a Redirect Rule `www.vidhilikhit.in/*` → `https://vidhilikhit.in/${1}` (301), `NEXT_PUBLIC_ONLINE_BOOKING=on` → Retry build. Then remove `new.vidhilikhit.in` everywhere step 10 added it.

## Go-live checklist

- [ ] Steps 1–11 above.
- [ ] Siddhesh signs in on vidhilikhit.in/dashboard/ (owner), connects booking.vidhilikhit@gmail.com's calendar, adds the team, sets weekly hours and time off, checks consultations and prices, brings in the reviews ("Bring them here"). Nothing from the test dashboard carries over.
- [ ] Sign in with an email code and with Google; the welcome email arrives from `no-reply@vidhilikhit.in`.
- [ ] Online booking: the rehearsal's ₹1 payment, confirmed and cancelled with a refund, before turning it on.
- [ ] The sweep runs every 5 minutes (Integrations → Cron → `booking-sweep` succeeding).
- [ ] Notifications on a phone (the installed app).
- [ ] `public/_redirects` checked against the Wix sitemap (301s), `/sitemap.xml` and `/robots.txt` on the real domain.
- [ ] Google Search Console (domain property, verified by DNS) + Bing Webmaster Tools: submit `/sitemap.xml`, request indexing of `/en/`, `/hi/`, `/mr/`.
- [ ] Google Business Profile "Vidhilikhit by Nakshatra Astrology" (Pusad) with the site link; social profiles in `siteConfig.social`.
- [ ] Marketing emails: optionally `MARKETING_FROM` and `MARKETING_DAILY_LIMIT` (default 200, under Brevo's 300 a day, which sign-in and booking emails share).
- [ ] Daily rebuild at 00:05 IST (Supabase `pg_cron` → the deploy hook) so Rashifal and Panchang HTML match the day; readings already refresh in the browser without it.
