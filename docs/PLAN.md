# Vidhilikhit - Build Plan

Rebuild of https://www.vidhilikhit.in (Wix) as a fast, creative, multilingual astrology site for **Vidhilikhit by Nakshatra Astrology** (Siddhesh, Pusad, Maharashtra).
Inspiration: https://astrotalk.com (structure and free-tool UX), adapted for a single astrologer.

Status: **Phases 3 (Supabase + login), 4 (booking + payments) and 5 (dashboard) built and merged to `master`; the newest dashboard work (meeting links added later, the notes editor, voice and Hindi/Marathi typing) needs the next function deploy for its `meet` route.**
- Phase 4: `/book/<slug>/` (time → details → contact → pay), Razorpay with held payments charged only when Siddhesh confirms, status page, Meet links, cancellations and refunds under the policy (≥ 24 h full refund; later none, one free reschedule), webhook, 5-minute sweep (`docs/booking-payments/SKILL.md`). Only confirmed sessions take a time: many clients may request one and Siddhesh picks. On in preview builds with test keys.
- Phase 5 so far: `/dashboard/` (owners and the team, English; **two roles**: owners see everything, team members run bookings and the website without seeing money, prices, settings or the team) with a sidebar and phone tab bar: requests to confirm with clashes shown, confirm at another time, reschedule, decline, cancel and refund (owners choose how much goes back, also on finished sessions), the bookings list and a booking's page, Google Calendar; **Availability** (weekly hours, session rules, time off, live preview; no rebuild needed), **Team** (access, booking emails, owners make owners), **New booking** (the team books for a client: already paid, free, or a payment link that confirms itself when paid), the **content store with Publish** (drafts go live together and Cloudflare rebuilds the site), **Consultations** (prices, order, visibility, words, new ones), **Pages** (every page's words in three languages with a live preview of the real page; section order and visibility), **Reviews** (clients send them through `/review/`; approve, order, highlight, add), **Clients** (owners edit their contact details) and **Payments** (CSV; failed attempts with Razorpay's reason), **notes** (private team notes; notes and files shared with the client in their account; a formatting editor that keeps formatting pasted from anywhere), **meeting links** (Add Google Meet or paste one later, emailed to the client; Send on WhatsApp in one tap), **writing help** in every field (voice typing in English, Hindi and Marathi; English letters turned into Hindi or Marathi), **Rashifal** (his own reading for any rashi, day, week or month, live at once; the generator's sentences with a preview that finds where each shows), **emails around a session** (a reminder the day before, a review request after) and **Settings** (contact details, social profiles) (`docs/dashboard/SKILL.md`).
- Waiting on the owner: push the `availability_team`, `site_content`, `reviews` and `notes` migrations, set `DEPLOY_HOOK_URL`, and deploy the function.
- Schema and row-level security: profiles, admin emails, bookings (read side), saved kundlis. Policies are tested in PGlite by `npm test`.
- Passwordless sign-in by emailed code or Google; guest bookings join the account once its email is proven.
- `/account/`: "For you" (rashi + today's reading), bookings, saved kundlis, profile (with gender, and a phone number with its country code). "Save to my account" on the Kundli.
- Welcome email (backend `POST /api/account/welcome`, once per account) and a one-tap Sign in button in the code email.
- Personal touches when signed in: header initial, hero greeting, "your rashi" in the menu and Rashifal, Kundli Milan fills your side.
- New menu: "Free tools" panel on desktop, a bottom sheet on phones (tab bar → Menu). Branded PDF reports with "Send PDF".
- Waiting on the owner: apply both migrations and the settings in `docs/supabase/SKILL.md` (URLs, email template, Resend SMTP, Google, first owner, welcome email secrets + function deploy).

Phases 1–2 are committed. In production, booking stays on WhatsApp until launch (feature flag).

---

## 1. Goals, in priority order

1. **User-friendly and creative.** Every section feels hand-crafted, animated with purpose, and works one-handed on a phone.
2. **Bookings that just work.** Pick a slot → pay (Razorpay) → Siddhesh confirms → Google Meet link by email.
3. **Free tools people come back for.** Kundli, Kundli Milan, Manglik check, Panchang, daily Rashifal - all downloadable as PDF.
4. **Strong SEO and readable by AI agents.** Every public page is pre-rendered HTML in English, Hindi and Marathi.
5. **Config-driven.** All text, images, section order and services come from config/content, editable from Siddhesh's dashboard with live preview.
6. **₹0 running cost** (only the domain renewal).

## 2. Hard requirements (agreed)

| Area | Decision |
|---|---|
| Brand | "Vidhilikhit by Nakshatra Astrology" (astrologer Siddhesh Sharad Joshi); same logo |
| Languages | English, Hindi, Marathi |
| Services | 9 bookable services (see §8) |
| Booking | Guest checkout allowed; Razorpay; held until Siddhesh confirms; Google Meet |
| Availability | Working hours set in dashboard **minus** busy times on Siddhesh's Google Calendar |
| Emails | Booking received, confirmed, rescheduled, declined, reminder, review request |
| Unapproved bookings | Reminder email; auto-declined 2 h before the slot → "refund pending" |
| Refunds | From the dashboard by an owner: any amount up to what's left, optionally cancelling the session; the client is emailed |
| Login | Supabase: email one-time code + Continue with Google |
| Roles | Owners (Siddhesh, and anyone made an owner) see and do everything; team members run bookings and the website without seeing money, prices, settings or the team. Everyone else lands on their account page |
| Times / money | IST everywhere; prices in ₹ |
| Kundli maths | Calculated in-house with `astronomy-engine` (MIT), no paid API |
| Horoscope | Today, tomorrow, weekly and monthly per rashi, generated from real planet positions + editable templates; no blog |
| Theme | Light and dark toggle; light by default (the owner's choice, 2026-11-01); the visitor's choice is remembered |
| Trust facts | Siddhesh has practised **10+ years**; current site photo reused; no invented numbers |
| Cost | **Everything free for now** - see §17 |
| Shop | Dropped |
| Backend | **Supabase Edge Functions** running one **Hono** app (TypeScript), written to be portable so it can later move to Node.js or Next.js route handlers without a rewrite (see §8) |
| Hosting | Static Next.js site on Cloudflare + Supabase (database, login, storage, Edge Functions) + Resend - all free |
| Razorpay | Developer's test account now, Siddhesh's live account later (keys only in env/secrets) |
| Domain | Registered at Wix; move decided at launch |
| Styling | Tailwind CSS **v3**, Framer Motion (`motion` package), light/dark themes (light by default) |

## 3. Tech stack (all free)

| Purpose | Choice | Why |
|---|---|---|
| Framework | Next.js 16 (App Router) with `output: 'export'` | Pre-rendered HTML = SEO + free static hosting with no request limits |
| Backend | Supabase Edge Functions (Deno) running one `hono` app (MIT) | 2 s CPU per request, 500,000 calls/month free, next to the database; Hono also runs on Node.js and inside Next.js, so the backend stays portable |
| Language | TypeScript (`.tsx`/`.ts`), strict; shared types in `src/types/` | Project is already TS; safer config schemas |
| Styling | Tailwind CSS 3.4, `darkMode: 'class'` | Agreed; tokens via CSS variables |
| Animation | `motion` (Framer Motion's current package name, v14, React 19 ready) with `LazyMotion` | Small bundle, `prefers-reduced-motion` respected |
| Themes | `next-themes` | No flash of wrong theme on static pages |
| Validation / config schemas | `zod` | One schema per section → validates content **and** auto-builds dashboard forms |
| Database & login | Supabase (Postgres, Auth, Storage, Realtime, `pg_cron` + `pg_net` to call the backend's cron routes) | Free tier covers this site |
| Email | Resend (free: 100/day, 3,000/month): Supabase custom SMTP for login codes; the backend sends booking emails through Resend's HTTP API (Edge Functions block SMTP ports) | Supabase's built-in email can't email clients |
| Payments | Razorpay Checkout (test mode now) | Agreed |
| Astronomy | `astronomy-engine` | MIT, ±1 arcminute, tested against JPL Horizons |
| Places | Bundled GeoNames city list (lat/long + IANA time zone), lazy-loaded | No geocoding API to rate-limit or break |
| Icons | `lucide-react` (UI) + custom SVGs (rashis, grahas, yantras) | Consistent, theme-aware |
| PDFs | Browser-rendered report → `html-to-image` + `jspdf` | PDF libraries break Hindi/Marathi conjuncts; the browser shapes them correctly |
| Forms | `react-hook-form` + `zod` | Accessible, typed |
| Dates | `date-fns` + `Intl` | IST formatting in 3 languages |
| Tests | `vitest` (astro engine, slot logic), Playwright smoke tests later | Accuracy matters for kundli |
| Lint | Existing `eslint-config-next`; `npm run lint -- --max-warnings 0` must pass | Agreed |

Static export limits to design around (from Next 16 docs): no Server Actions, Proxy, ISR, cookies, rewrites/redirects in `next.config`, default image optimizer, or unknown dynamic URL segments. So:
- All server work lives in the **Edge Functions backend** (§8).
- Redirects live in Cloudflare's `_redirects` file.
- Records with unknown IDs use query strings (`/account/bookings?id=…`).
- Images are pre-optimised (WebP/AVIF) and served with `unoptimized`.
- **Publish = rebuild** (~2 min). Cloudflare's free plan gives 3,000 build minutes a month.

## 4. Visual identity

Derived from the logo: lotus mandala, **deep indigo `#16003B`** wordmark and **saffron gold `#F6AC0B`** icon.

| Token | Light ("Dawn") | Dark ("Midnight") |
|---|---|---|
| `bg` | Ivory `#FFFBF2` | Night indigo `#0B0420` |
| `surface` | `#FFFFFF` | `#160A33` |
| `text` | Indigo `#16003B` | Ivory `#F8F1E3` |
| `muted` | `#5B4E72` | `#B9AED0` |
| `primary` | Indigo `#2A0F5C` | Gold `#F6AC0B` |
| `accent` | Gold `#F6AC0B` (fills/large text only) | Lavender `#B9A7E8` |
| `accent-text` | Deep gold `#9A6400` (AA on ivory) | Gold `#F6AC0B` |

- Exact values tuned for **WCAG AA contrast** during build; gold is never used for small text on light backgrounds.
- **Logo:** no vector original exists, so the 5000×5000 PNG from the current site is traced once into SVG (shapes unchanged, checked side by side with the original). As SVG it scales sharply, takes the theme colour, and can animate. Indigo in light mode, the same logo recoloured ivory/gold in dark mode. The mandala icon alone is used for the favicon, loader and animated hero.
- **Default theme:** light for every visitor, whatever the device is set to (the owner's choice, 2026-11-01); the toggle offers light and dark, and the choice is remembered.
- **Fonts** (via `next/font`, self-hosted at build):
  - Headings: an elegant serif close to the wordmark (e.g. Cormorant Garamond) + Tiro Devanagari Hindi/Marathi for हिंदी/मराठी headings.
  - Body: Mukta (Latin + Devanagari in one family).
- **Motion language:** slow orbital rotation, twinkling stars, gold lines that "draw" on scroll, springy card lifts. All animation is transform/opacity only (smooth on low-end phones), off when the device asks for reduced motion.
- **Imagery:** custom SVG illustrations (rashis, grahas, yantras, mandalas) we draw ourselves + free-licence photos (Unsplash/Pexels) where photos help. Siddhesh's photo from the current site (it already has a circular crop, so it's shown as a circular portrait).
- **Custom CSS:** only `globals.css` with the Tailwind layers, the theme CSS variables, and nothing else. Keyframes (twinkle, orbit, shimmer) live in `tailwind.config.js`.

## 5. Information architecture

URLs are language-prefixed: `/en/…`, `/hi/…`, `/mr/…`. `/` redirects to `/en/`. Old Wix URLs get 301 redirects so Google rankings carry over.

### Public pages (each in 3 languages)

| Page | Path (under `/[lang]`) | Notes |
|---|---|---|
| Home | `/` | See §6 |
| Consultations | `/services` | Filter by life area |
| Service detail ×9 | `/services/[slug]` | Slugs kept from the old site |
| Book | `/book/[slug]` | 5-step flow (§8) |
| Booking status | `/book/status?id=` | After payment: "waiting for Siddhesh" |
| Free Kundli | `/kundli` | Results + PDF |
| Kundli Milan | `/kundli-matching` | 36-guna table + PDF |
| Manglik check | `/manglik-dosha` | + PDF |
| Panchang | `/panchang` | Today / any date, any city + PDF |
| Rashifal hub | `/horoscope` | 12 rashis; Today · Tomorrow · Weekly · Monthly tabs |
| Rashi pages ×12 per period | `/horoscope/[period]/[rashi]` | `today`, `tomorrow`, `weekly`, `monthly` × Mesh … Meen (48 pages per language, each its own URL for search) |
| Remedies | `/remedies` | Replaces "Readings" (§6.9) |
| About Siddhesh | `/about` | Lineage story |
| Reviews | `/reviews` | + `/reviews/write?token=` |
| Contact | `/contact` | Form → Supabase + email |
| Policies | `/privacy`, `/terms`, `/refund-policy`, `/disclaimer` | Refund page needed for Razorpay go-live |
| Login | `/login` | Email code / Google |
| My account | `/account` | Client area (§9) |

Admin lives outside the language tree at **`/dashboard`** (English UI). `/dashboard` and `/account` load in the browser, check the login before showing anything, and get data only through Supabase row-level security and the backend, so nobody can see data they don't own.

### Navigation
- **Desktop header:**
  - Left: logo.
  - Centre: Consultations · Free Kundli · Kundli Milan · Rashifal · Panchang · Remedies · About.
  - Right: language switcher (EN / हिं / मरा), theme toggle, Login/avatar, gold **Book Now** button.
  - Transparent over the hero, turns frosted-glass on scroll.
- **Mobile:**
  - Slim top bar (logo + Book).
  - App-style **bottom tab bar**: Home · Kundli · Rashifal · Book · Account.
  - Floating WhatsApp button sits above it.
- **Footer:**
  - Columns: Free Tools · Rashifal (12) · Consultations (9) · Company · Legal.
  - Contact block, trust badges (Secure payments by Razorpay · Private & confidential · Sessions on Google Meet), socials, language switcher.

## 6. Home page - section by section

Order and visibility come from `home.config.ts`; Siddhesh can reorder or hide sections in the dashboard.

1. **Hero - "Cosmic Lotus"**
   - The logo mandala rotates slowly behind the headline, with the 9 grahas orbiting on thin gold rings, over a twinkling star field with gentle parallax.
   - Headline "Let the Stars Guide You", two CTAs: *Book a consultation* / *Get free Kundli*.
   - A glass **Quick Kundli** card (name, date, time, place) jumps straight to results.
   - Below it, trust chips with real facts only: **10+ years of practice** · English, हिंदी, मराठी · Sessions on Google Meet · Secure payments by Razorpay.
2. **Today in the Sky.** A live strip with today's tithi, nakshatra, yoga, sunrise/sunset and Rahu Kaal, calculated in the browser for Pusad or the visitor's city. On phones all of it sits still on a night-sky panel. (Astrotalk's fake "Priya just booked…" ticker is deliberately *not* copied.)
3. **Cosmic Toolkit (bento grid).**
   - Asymmetric tiles: a big Kundli tile with a mini chart drawing itself, Kundli Milan with two rings interlocking, Manglik, Panchang, and a Moon-sign finder.
   - Each tile is labelled "Free · PDF".
   - Tilt-on-hover on desktop, tap ripple on mobile.
4. **Consultations.**
   - Filter chips: Career · Love · Marriage · Wealth · Home/Vastu · Quick questions.
   - Cards show icon, duration, ₹ price and a "What you get" reveal, with a *Book* button.
   - Snap-scroll carousel on mobile.
5. **Rashifal Wheel.**
   - A circular wheel of 12 rashi glyphs; choosing one spins the wheel (spring) and opens today's reading.
   - The reading shows love/career/health/money meters, lucky colour swatch and number, and a Today/Tomorrow toggle.
   - Swipeable chips on mobile.
6. **Meet Siddhesh.**
   - Circular portrait ringed by the slowly turning gold mandala, with a "10+ years" badge.
   - A scroll-animated timeline: family of priests in East Maharashtra → childhood study of the stars → engineer and astrologer.
   - Specialities, languages, and a CTA.
7. **Your Journey (how it works).** Five steps joined by a constellation line that draws on scroll: Choose → Share birth details & pay → Siddhesh confirms → Meet on Google Meet → Notes & remedies in your account.
8. **Reviews.**
   - Two marquee rows moving in opposite directions, pausing on hover.
   - Rating summary pulled from approved reviews.
   - Starts with the current sample reviews until real ones are added.
9. **Remedies teaser.**
   - Six cards with sacred-geometry art: Yantra, Mantra, Gemology, Vedic remedies, Self-alignment (was "Rectify Yourself"), Tantra.
   - Cards flip/reveal to a rewritten description and the matching consultation.
   - Links to the full `/remedies` page.
10. **FAQ.** An accordion with matching FAQ structured data.
11. **Final CTA - "Ask the Stars".** A dark band where stars join into the lotus, with Book + WhatsApp buttons.

Inner pages reuse the same section components with different configs (e.g. service pages = Hero variant + "What you get" + Journey + FAQ + CTA).

## 7. Free tools (astro engine)

`src/lib/astro/` is pure TypeScript, runs in the browser, and has no network calls.

- **Core:**
  - Sidereal positions of Sun…Saturn + Rahu/Ketu (node type configurable).
  - Lahiri ayanamsa, lagna, whole-sign houses.
  - Rashi, nakshatra + pada, Navamsa (D9), Vimshottari dasha.
- **Kundli:** basic details, planet table, North and South Indian charts (SVG, both themes), D9, dasha timeline, Manglik.
- **Kundli Milan:** Ashtakoota (Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi) out of 36, Manglik for both, plain-language verdict.
- **Panchang:** tithi, nakshatra, yoga, karana, vara, sunrise/sunset, moonrise, Rahu Kaal, Yamaganda, Gulika, Abhijit.
- **Birth place:** search a bundled city list (lazy-loaded only on tool pages). The city's time zone handles historical offsets; there's a manual lat/long fallback.
- **Accuracy:** a `vitest` suite of ~50 reference birth charts cross-checked against established Vedic software must pass before launch.
- **Downloads:** every tool has **Download PDF** (branded, in the chosen language) and **Share**. Logged-in users can **Save** kundlis to their account.

### Rashifal generator (today, tomorrow, weekly, monthly)
All four periods come from the same in-house engine, so they cost nothing.

| Period | Based on |
|---|---|
| Today / Tomorrow | Moon's transit house from the rashi (gochar) + tara bala of the day's nakshatra + day lord |
| Weekly (Mon–Sun) | Moon's path through the houses that week + any planet changing sign, turning retrograde or direct that week |
| Monthly | Sun's transit house (changes at each Sankranti) + Mars/Mercury/Venus sign changes in the month + Jupiter, Saturn, Rahu/Ketu house positions |

- Each factor picks passages from a template library (per language, stored in Supabase, editable), with love/career/health/money meters, lucky colour and number.
- Choices are deterministic for each date/week/month, so the text never changes on refresh.
- Siddhesh's manual override for any rashi and period always wins.
- A scheduled daily rebuild (00:05 IST) bakes the current text into the HTML for Google. The browser recalculates if the page is stale.

## 8. Consultations and booking

### Services (seed data, editable)

| Service | Duration | Price |
|---|---|---|
| Complete Birth Chart Reading | 25 min | ₹4,999 |
| Career Consultation | 25 min | ₹3,299 |
| Love & Relationship Solutions | 25 min | ₹2,699 |
| Basic Birth Chart Reading | 20 min | ₹2,199 |
| Match Making | 30 min | ₹2,199 |
| Gemstone Suggestions | 15 min | ₹1,999 |
| Prasna Analysis | 15 min | ₹1,599 |
| Business Astrology | 20 min | ₹1,299 |
| Vastu-Shastra Consultation | 25 min | ₹15,599 |

### Booking flow (`/book/[slug]`)
1. **Service** - confirm the service; price and duration shown.
2. **Date & time** - calendar of open IST slots (working hours − existing bookings − Google busy times − minimum notice).
3. **Details** - fields depend on the service:
   - Birth details for most services.
   - Two people for Match Making.
   - Property address for Vastu.
   - Just the question for Prasna.
   - Logged-in users get saved details pre-filled.
4. **Contact** - name, email, phone (guest OK). The booking attaches to the account later by email.
5. **Pay** - Razorpay Checkout. The slot is **held for 10 minutes** during payment, then released if unpaid.

Then a status page and email: *"Booking received - waiting for Siddhesh to confirm."*

### Booking states
`held` → `awaiting_approval` → `confirmed` → `completed` | `no_show`

Also:
- `awaiting_approval` → `declined` → `refund_pending` → `refunded`
- `confirmed` → `rescheduled` (time changes, same booking, email sent, client view updates live)
- `held` → `expired`

Every change is written to a `booking_events` history.

### Backend (Supabase Edge Functions + Hono)

One Edge Function, `api`, runs a single Hono app with all routes. Supabase recommends this "one function, many routes" setup because it means fewer cold starts.

| Route | Job |
|---|---|
| `GET /availability` | Returns open slots (uses the stored Google token for free/busy) |
| `POST /bookings/order` | Validates slot, creates hold + Razorpay order |
| `POST /bookings/verify` | Checks Razorpay signature after checkout |
| `POST /webhooks/razorpay` | Source of truth for `payment.captured` / failures (signature-verified) |
| `POST /admin/bookings/:id/{confirm,reschedule,decline,complete,refunded}` | Siddhesh's actions; confirm creates the Calendar event + Meet link |
| `POST /admin/content/publish` | Triggers the Cloudflare rebuild |
| `GET /google/callback` | Stores Siddhesh's Google connection (Calendar + Meet) |
| `POST /contact` | Stores message + notifies Siddhesh |
| `POST /cron/:job` | Scheduled jobs (below), protected by a secret header |

Simple reads and writes the user owns (profile, saved kundlis, approved reviews, draft content) go straight from the browser to Supabase under row-level security. The backend handles anything involving money, secrets, Google or email.

Scheduled jobs: Supabase `pg_cron` + `pg_net` call `POST /cron/<job>` on a schedule (list at the end of this section).

### Portable by design (move to Node.js or Next.js later)
The backend is written so it can leave Supabase Edge Functions without a rewrite:

```
supabase/functions/
  api/
    index.ts        # Deno entry: Deno.serve(app.fetch) - the ONLY Deno-specific line
    deno.json       # npm: dependencies (hono, zod, @supabase/supabase-js)
  _shared/          # all real backend code, runtime-neutral
    app.ts          # the Hono app: routes + middleware (auth, validation, errors)
    env.ts          # reads config from an injected env object, never Deno.env directly
    services/       # booking, payments, google, email, content, cron - pure TypeScript
```

Rules:
- Only **web-standard APIs**: `fetch`, `Request`/`Response`, `URL`, `crypto.subtle` (for Razorpay HMAC). These work the same in Deno, Node.js and Next.js. No `Deno.*` outside `api/index.ts`.
- **npm packages only** (via `npm:` specifiers), so the same packages install in Node.
- The **vitest suite runs the Hono app and services in Node** on every change. If anything Deno-only slips in, the tests fail, so portability is checked continuously, not hoped for.
- The **frontend calls the backend through one API client** whose base URL is a single setting (`NEXT_PUBLIC_API_URL`).

Moving later is mostly configuration:

| Move to | What changes |
|---|---|
| **Next.js** | Add `src/app/api/[[...route]]/route.ts` that mounts the same Hono app with Hono's Next.js adapter; read env from `process.env` |
| **Node.js** | A 3-line server file using `@hono/node-server` |
| Both | Point `NEXT_PUBLIC_API_URL`, the Razorpay webhook URL, the Google redirect URL and the `pg_cron` targets at the new address; copy secrets |

The database, login and files stay on Supabase either way. What *doesn't* get easier is hosting a Node/Next server for free (that's why Edge Functions were chosen).

### Scheduled jobs (`POST /cron/<job>`)
- Expire holds.
- Approval reminders.
- Auto-decline 2 h before the slot.
- Session reminders.
- Review request after completion.
- Daily site rebuild.
- Keep-alive so the free Supabase project never pauses.

## 9. Client account (`/account`)

- **Bookings:** upcoming and past, live status, Meet link once confirmed, reschedule notices in real time, "Request a new time".
- **Payments:** every transaction with Razorpay ID, amount, status (paid / refund pending / refunded), and a **downloadable receipt (PDF)**.
- **Session notes:** notes, remedies and PDFs Siddhesh attached after the session.
- **Saved kundlis:** re-open or download.
- **Profile:** name, phone, saved birth details, language preference.
- **Login routing:** after sign-in, owner/admin emails go to `/dashboard`; everyone else goes to `/account`. Security is enforced in Supabase (row-level security) and in the backend's admin routes, not just in the UI.

## 10. Siddhesh's dashboard (`/dashboard`)

| Module | What it does |
|---|---|
| **Home** | Bookings awaiting approval (Confirm / Reschedule / Decline inline), today's and tomorrow's sessions with Meet links, month stats, refunds pending |
| **Bookings** | List + calendar views, filters, search; detail shows contact, birth details, question, payment, history, **auto-generated kundli**, private notes, attach notes/remedies/PDF for the client |
| **Availability** | Weekly hours, gap between sessions, leave dates, minimum notice, booking window, Google Calendar connect |
| **Services** | Edit name/description (3 languages), price, duration, image, order, show/hide, booking form fields |
| **Clients** | Everyone who booked, their history, total paid, notes |
| **Payments** | All payments, refunds pending/done (enter Razorpay refund ref), CSV export |
| **Reviews** | Approve, edit, hide, add manually; copy a shareable "write a review" link |
| **Rashifal** | Edit templates; override any rashi/day; preview |
| **Site content** | Every section's text/images per language, section order and visibility, page SEO titles/descriptions, logo, contact details, socials, policies. **Side-by-side live preview** renders the real section components with the draft, instantly on save. **Publish** → site rebuilds in ~2 min (status shown) |
| **Access** | Add/remove emails that can open the dashboard (only Siddhesh, the owner, can change this) |
| **Settings** | Google connection status, email sender name, WhatsApp number |

## 11. Config-driven architecture

```
src/
  app/                          # routes only - thin, no business logic
    [lang]/…                    # public pages (generateStaticParams for en/hi/mr)
    [lang]/account/…            # client area (loads in browser, data via RLS + backend)
    dashboard/…                 # admin (loads in browser, owner/admin checked by RLS + backend)
    sitemap.ts  robots.ts  llms.txt/route.ts  (force-static)
  config/
    site.config.ts              # brand, contact, socials, locales, default SEO
    theme.config.ts             # design tokens → CSS variables
    navigation.config.ts        # header, footer, mobile tab bar
    features.config.ts          # feature flags (tools, rashifal, reviews…)
    pages/home.config.ts        # ordered sections: { id, type, variant, enabled }
    pages/*.config.ts
  content/                      # seed content (first load into Supabase)
    en/*.json  hi/*.json  mr/*.json
  components/
    common/                     # shared building blocks
      Button, Container, SectionHeading, Logo, ThemeToggle, LanguageSwitcher,
      Header, Footer, MobileTabBar, Modal, Accordion, Carousel, Tabs,
      motion/ (Reveal, Stagger, Parallax, Orbit), form/ (Input, DatePicker,
      TimePicker, PlaceSearch), charts/ (NorthIndianChart, SouthIndianChart),
      icons/ (rashi, graha, yantra SVGs), SectionRenderer
    section/
      hero/                     # one folder per section - everything it needs
        Hero.tsx                #   component ('use client' when animated)
        hero.schema.ts          #   zod schema of its content (also drives dashboard form)
        hero.motion.ts          #   animation variants
        index.ts                #   public export
      sky-today/ toolkit/ consultations/ rashifal-wheel/ meet-siddhesh/
      journey/ reviews/ remedies/ faq/ final-cta/ …
      registry.ts               # section type → component + schema
  lib/
    astro/                      # kundli, milan, panchang, rashifal engine (+ tests)
    api/                        # typed client for the backend (base URL from config)
    supabase/  razorpay/  i18n/  seo/  pdf/  utils/
  hooks/
  types/                        # all shared TypeScript types, one file per domain
    config.ts  content.ts  section.ts  service.ts  booking.ts  payment.ts
    astro.ts  rashifal.ts  user.ts  i18n.ts
    supabase.ts                 # generated from the database schema
    index.ts                    # re-exports
supabase/
  migrations/  seed/            # schema, RLS, cron schedules
  functions/api/  functions/_shared/   # the portable Hono backend (§8)
docs/                           # agent skills (see §13)
```

Rules:
- Sections are **pure**: they receive `content` + `variant` props and never fetch data themselves. That's what lets the dashboard preview render them with draft content.
- **Content source at build:** published content from Supabase. Repo JSON is only the first seed. If Supabase is unreachable the build **fails** and the previous version stays live, so the site never ships empty.
- **Types shared with the backend:** `src/types/` is the single source. The backend imports them by relative path (e.g. `../../../src/types/api.ts`); confirmed in Phase 0 that Supabase's bundler includes them, so no copy step is needed. Those files must stay self-contained (no `@/` imports).
- **Types:** anything used by more than one file lives in `src/types/`. Section content types are inferred from that section's zod schema (`z.infer`) and re-exported from `src/types/section.ts`, so the schema and the type can't drift apart. No `any`.
- **No hard-coded copy in components.** Every string is a content key, and UI labels use `src/content/<lang>/ui.json`.
- Tailwind classes only; `cn()` helper (`clsx` + `tailwind-merge` **v2.6**, the last version that supports Tailwind v3) for variants. No inline styles except computed values (e.g. chart coordinates).
- **Comments:** JSDoc on every exported component/function/config type; inline comments for non-obvious logic (astro maths, slot calculation, RLS). No noise comments.

## 12. SEO and AI-agent readiness

- All public pages are pre-rendered HTML in 3 languages with `hreflang` alternates, canonical URLs and per-page titles/descriptions from config.
- **Structured data (JSON-LD):** `ProfessionalService` (name, address Pusad, phone, hours), `Person` (Siddhesh), `Service` + `Offer` (₹ prices) per consultation, `FAQPage`, `BreadcrumbList`, `WebSite`.
- `sitemap.xml` (with language alternates) and `robots.txt` generated at build. Social preview images are generated per page at build.
- **For AI agents:** `/llms.txt` (site summary, services, prices, how to book, policies) and `/llms-full.txt`, built from the same config. Content is in the HTML, not hidden behind scripts.
- **Cloudflare:** turn **off** the default "block AI crawlers" setting, which is on for new domains.
- 301 redirects (Cloudflare `_redirects` file) for every old Wix URL (`/complete-birth-chart-reading` → `/en/services/complete-birth-chart-reading`, `/readings` → `/en/remedies`, `/weekly-horoscope` → `/en/horoscope`, …).
- **Performance budget:** LCP < 2.5 s on a mid-range phone, CLS < 0.1. Fonts subset and self-hosted; images AVIF/WebP; motion loaded lazily.
- **Accessibility:** WCAG AA contrast, keyboard navigation, focus rings, labelled forms, alt text, reduced-motion support.

## 13. Docs and agent skills (`docs/`)

One folder per topic, each with a `SKILL.md` (front-matter `name` + `description`, then how-to, rules and examples) so any agent can work on that area safely:

```
docs/
  PLAN.md                      # this file
  architecture/SKILL.md        # folders, static-export rules, data flow
  config-and-content/SKILL.md  # adding/editing config, content keys, 3 languages
  sections/SKILL.md            # how to build a section (schema, motion, registry)
  sections/<section>/SKILL.md  # one per section: purpose, content schema, variants
  design-system/SKILL.md       # tokens, Tailwind usage, themes, motion rules
  astro-engine/SKILL.md        # calculations, conventions, test references
  backend/SKILL.md             # Hono app, portability rules, adding a route, auth checks, migrating to Node/Next
  booking-payments/SKILL.md    # states, Razorpay test/live, webhooks
  supabase/SKILL.md            # schema, RLS, storage, cron schedules
  dashboard/SKILL.md           # modules, preview/publish
  seo/SKILL.md                 # metadata, JSON-LD, llms.txt, redirects
  i18n/SKILL.md                # locales, fonts, translation workflow
  deployment/SKILL.md          # Cloudflare, env vars, go-live checklist
```

How agents find them:
- `docs/` is the single source of truth.
- Each **topic** folder is symlinked into `.claude/skills/<topic>`, so Claude Code discovers them automatically. Section docs aren't linked one by one, to keep the skill list short; `sections/SKILL.md` indexes them.
- `AGENTS.md` lists every skill with a one-line summary, for agents that don't read `.claude/skills` (Codex, Cursor and others).

## 14. Data model (Supabase, high level)

`profiles` · `admin_emails` (owner flag) · `services` (+ translations) · `availability_rules` · `blocked_dates` · `bookings` · `booking_events` · `payments` · `refunds` · `session_attachments` (Storage) · `reviews` · `review_invites` · `site_content` (key, locale, draft, published) · `page_sections` (order/visibility) · `rashifal_templates` · `rashifal_overrides` · `saved_kundlis` · `contact_messages` · `google_connection` (encrypted tokens, admin-only) · `settings`.

Row-level security on every table: clients see only their own rows; admin emails see everything; public can read only published content, active services and approved reviews.

## 15. Phases

| # | Phase | Done when |
|---|---|---|
| 0 | **Foundation** - tokens, fonts, themes, motion setup, i18n routing, config + registry, `SectionRenderer`, docs skeleton, static export deployed to Cloudflare, Hono `api` function skeleton deployed to Supabase | Themed shell live on a Cloudflare URL in 3 languages; `GET /health` answers from Supabase **and** passes the same test in Node; lint passes |
| 1 | **Public site** - header/footer/tab bar, all home sections, services, about, remedies, reviews, contact, policies (seed content) | Every page responsive, animated, Lighthouse SEO/a11y ≥ 95 |
| 2 | **Astro engine + tools** - calculations + tests, Kundli, Milan, Manglik, Panchang, Rashifal, PDFs | Reference-chart tests pass; PDFs correct in all 3 languages |
| 3 | **Supabase + auth** - schema, RLS, email code + Google, Resend SMTP, client account | Login works; guest bookings attach by email |
| 4 | **Booking + payments** - availability, holds, Razorpay test, webhook, emails, Google Calendar + Meet | End-to-end test booking with test card/UPI |
| 5 | **Dashboard** - all modules, live preview, publish, access control | Siddhesh can run the business without touching code |
| 6 | **Launch prep** - redirects, llms.txt, JSON-LD audit, performance, Razorpay live keys, domain | Go-live checklist complete |

## 16. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Domain at Wix can't hand DNS to Cloudflare (needed for bare `vidhilikhit.in`) | Decide at launch: transfer domain, or serve `www` + redirect |
| Supabase free project pauses after 7 idle days | Daily keep-alive job |
| Resend free cap 100 emails/day | ~5 emails per booking → ~20 bookings/day headroom; monitor |
| Google OAuth apps in "Testing" issue refresh tokens that expire in 7 days | Publish the OAuth app (Siddhesh sees a one-time "unverified app" notice) |
| Devanagari breaks in most PDF libraries | Browser-rendered PDFs |
| Kundli accuracy | Reference test suite; birth-time precision note in the UI |
| Static site has no server | All server work in the Edge Functions backend; rebuild on publish |
| Getting locked into Supabase Edge Functions | Portable Hono backend, web-standard APIs only, Node test run on every change (§8) |
| Edge Function cold start on the first call after a quiet spell | One function for all routes (fewer cold starts); slot list shows a loading state |
| Build depends on Supabase | Build fails safe; previous version stays live |
| Razorpay test mode treats cancel as success | Test cancellation in live mode before launch |

## 17. Free-tier check

Nothing in this plan needs a paid plan or a credit card right now.

| Service | Used for | Free allowance that matters |
|---|---|---|
| Cloudflare | Hosting the built site | Commercial use allowed; static files served with no request limit; up to 20,000 files per version; 3,000 build minutes/month |
| Supabase | Database, login, file storage, realtime, **backend (Edge Functions)**, scheduled jobs | 500 MB database, 1 GB files, 5 GB egress, 50,000 monthly users, 500,000 function calls/month (2 s CPU each) |
| Resend | Booking emails + login codes | 100 emails/day, 3,000/month |
| Razorpay | Payments | Test mode free; live mode has no monthly fee, only a cut of each payment |
| Google Cloud | Sign in with Google, Calendar + Meet links | Free (no billing account needed for these APIs) |
| GitHub | Code + automatic deploys | Free |
| npm libraries | Everything in §3 | Open-source |
| Fonts, icons, photos | Google Fonts, Lucide, Unsplash/Pexels | Free licences |

The only cost is the yearly domain renewal, already paid through Wix. If usage ever outgrows a free allowance, the table above shows where to look first.
