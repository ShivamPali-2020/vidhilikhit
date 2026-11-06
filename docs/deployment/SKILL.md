---
name: vidhilikhit-deployment
description: How Vidhilikhit is deployed — Cloudflare Worker serving the static build, environment variables, headers and redirects, Supabase function deploys, preview vs production, and the go-live checklist.
---

# Deployment

| Part | Where | Address |
|---|---|---|
| Website | Cloudflare Worker `vidhilikhit` (static assets from `out/`) | https://vidhilikhit.shivampali.workers.dev |
| Backend | Supabase Edge Function `api` (project `jvafbdaadvygldiergic`, Mumbai) | https://jvafbdaadvygldiergic.supabase.co/functions/v1/api |
| Code | GitHub `ShivamPali-2020/vidhilikhit`, deploy branch `master` | |

Everything is on free plans (docs/PLAN.md §17).

## Website (Cloudflare)

- `wrangler.jsonc`: assets-only Worker; `name` **must** stay `vidhilikhit` (matches the dashboard). `html_handling: auto-trailing-slash`, `not_found_handling: 404-page`.
- `public/_headers`: security headers (framing only by the site itself, `SAMEORIGIN` + `frame-ancestors 'self'`, because the dashboard's page editor shows the real page in a frame; the `Permissions-Policy` blocks the microphone except on `/dashboard/*`, for voice typing), long caching for `/_next/static/*`, a day for `/brand/*`, `/images/*`, `/og/*`, a week for `/data/*` (the birth-place list; rename it `places-v2.json` if its format changes), a day for `/app/*` (app icons), and never for `/sw.js` (the app's service worker must always be the newest). `public/_redirects`: 301s from the old Wix URLs (checked with `npm run preview`).
- Local check exactly as Cloudflare serves it: `npm run preview` → http://localhost:8787.
- **Database first.** When a change adds a migration, apply it (`npx supabase db push`, `docs/supabase/SKILL.md`) before deploying the site or the function, and before trying it on `npm run dev`. The website reads the new columns straight away; on the old schema the account page can't load ("Couldn't load your account").

### Automatic deploys (Workers Builds)

Cloudflare dashboard → Workers & Pages → `vidhilikhit` → Settings → Builds → Connect → GitHub (only this repo), branch `master`:
- Build command: `npm run build` (it first runs `scripts/content.mjs pull`: the content published from the dashboard, fetched with the publishable key. If Supabase can't be reached there, the build stops and the live site keeps its last version.)
- Deploy command: `npx wrangler deploy`
- Build variables: every `NEXT_PUBLIC_*` from `.env.example` with real values.

### Publishing from the dashboard (deploy hook)

The dashboard's **Publish** makes saved drafts live and rebuilds the site with them (about two minutes; the dashboard follows `/build-info.json` until the new content is there):
1. Cloudflare → Workers & Pages → `vidhilikhit` → Settings → Builds → **Deploy Hooks** → name "Dashboard publish", branch `master` → Create, and copy the URL.
2. Supabase → Edge Functions → Secrets: `DEPLOY_HOOK_URL` = that URL (it's a secret: anyone with it can start builds). Redeploy the function.

Without it, Publish still makes the content live for the backend (prices), and the dashboard says the site can't rebuild by itself; the next push to `master` picks the content up.

### Manual deploy

`npx wrangler login` (once, in your own terminal), then `npm run build && npm run deploy`.

## Environment variables

`NEXT_PUBLIC_*` values are public (they ship to the browser). Template: `.env.example`; local values: `.env.local` (git-ignored).

| Variable | Preview | Production |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://vidhilikhit.shivampali.workers.dev` | the real domain |
| `NEXT_PUBLIC_SITE_ENV` | `preview` → noindex + `robots.txt` blocks all | `production` |
| `NEXT_PUBLIC_SUPABASE_URL` / `_PUBLISHABLE_KEY` | Supabase project | same |
| `NEXT_PUBLIC_API_URL` | `…supabase.co/functions/v1/api` | same |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `_BING_SITE_VERIFICATION` | empty | the `content` of the Search Console / Bing meta tag (optional) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | test pair's public key | prod pair's public key (each environment its own; `node scripts/vapid-keys.mjs`, docs/app/SKILL.md). Empty: notifications off |

Secrets (Supabase secret key, Cashfree's secret key, Razorpay key secret and webhook secret, Resend key, Google client secrets, `GOOGLE_TOKEN_KEY`, `CRON_SECRET`) live only in Supabase secrets — never in `.env*` files that ship, never in chat. To set several at once, put them in a file **outside the repo** and run `npx supabase secrets set --env-file <file> --project-ref jvafbdaadvygldiergic`, then delete the file. The full list is in `docs/backend/SKILL.md`.

`NEXT_PUBLIC_SITE_ENV` also switches online booking: on in `preview` (the gateway's test keys), off in `production` until launch (`features.config.ts`).

## Backend

`npm run functions:deploy`. Secrets: `npx supabase secrets set NAME=value --project-ref jvafbdaadvygldiergic`. See `docs/backend/SKILL.md`.

## Go-live checklist (Phase 6)

- [ ] Connect the real domain (Wix: A/CNAME records, or transfer — decide at launch).
- [ ] `NEXT_PUBLIC_SITE_URL` → real domain, `NEXT_PUBLIC_SITE_ENV=production`; add the domain to `ALLOWED_ORIGINS`.
- [ ] Turn **off** Cloudflare's "block AI crawlers" setting.
- [ ] Google Search Console (domain property for vidhilikhit.in) + Bing Webmaster Tools: verify (DNS record, or the `NEXT_PUBLIC_*_SITE_VERIFICATION` tags), submit `/sitemap.xml`, request indexing of `/en/`, `/hi/`, `/mr/`.
- [ ] Google Business Profile "Vidhilikhit by Nakshatra Astrology" (Pusad) with the site link; add social profiles to `siteConfig.social`.
- [x] `public/_redirects` for every old Wix URL (301) — done in Phase 1; re-check against the Wix sitemap at launch.
- [ ] Cashfree (`docs/booking-payments/SKILL.md` → Cashfree), first with sandbox keys, then live (Siddhesh's account, KYC done):
  1. Put `PAYMENT_PROVIDER=cashfree`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET` and `CASHFREE_ENV` (`sandbox`, later `production`) in a file outside the repo; `npx supabase secrets set --env-file <file> --project-ref jvafbdaadvygldiergic`; delete the file; `npm run functions:deploy`.
  2. Cashfree dashboard → Payment Gateway → Developers → Webhooks: add `https://jvafbdaadvygldiergic.supabase.co/functions/v1/api/webhooks/cashfree`, version **2025-01-01**, events: payment success, failed, user dropped, refund (and auto refund).
  3. Developers → Whitelisting: add the website's domain (the workers.dev preview now, `vidhilikhit.in` at launch), or the payment window won't open in production.
  4. Book, pay, decline and cancel once each with test payments; in production, once with a real small payment, then set `booking: true` in `features.config.ts`.
  - (Razorpay instead: swap `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, add the live webhook with **`payment.authorized`**, new `RAZORPAY_WEBHOOK_SECRET`, `PAYMENT_PROVIDER=razorpay`.)
- [ ] Siddhesh connects his own Google Calendar in the dashboard (replacing the developer's), and becomes the owner in `admin_emails`.
- [ ] Brevo: `vidhilikhit.in` authenticated, sender `no-reply@vidhilikhit.in`, Supabase SMTP and the backend's `BREVO_API_KEY` / `EMAIL_FROM` set (`docs/supabase/SKILL.md` step 3); Google OAuth app for sign-in published.
- [ ] Marketing emails: optionally `MARKETING_FROM` (a verified Brevo sender) and `MARKETING_DAILY_LIMIT` (default 200, under Brevo's 300 a day); docs/backend/SKILL.md.
- [ ] Function secrets: `SITE_URL` → the real domain. Redeploy the function.
- [ ] Supabase Auth: add the real domain to Site URL and Redirect URLs, and to the Google OAuth client's JavaScript origins (`docs/supabase/SKILL.md`).
- [ ] Both Google Cloud projects (sign-in and calendar) → Google Auth Platform → Branding: home page, privacy and terms links on the real domain, and add it to Authorized domains (today they point at the workers.dev preview, with `shivampali.workers.dev` and `jvafbdaadvygldiergic.supabase.co` authorized). Both apps stay published ("In production"); Testing mode only admits listed test users and expires the calendar connection after 7 days.
- [ ] `DEPLOY_HOOK_URL` set (see "Publishing from the dashboard") so Publish rebuilds the site.
- [ ] Daily rebuild at 00:05 IST (Supabase `pg_cron` → Cloudflare deploy hook) so Rashifal and Panchang HTML match the day; readings already refresh in the browser without it.
