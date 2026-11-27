<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes - APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` - verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Vidhilikhit project guide

Website for **Vidhilikhit by Nakshatra Astrology** (Vedic astrologer Siddhesh; full name Siddhesh Sharad Joshi). Full plan: `docs/PLAN.md`.
Before changing an area, read its skill in `docs/` (also linked into `.claude/skills/` for Claude Code):

| Skill | Read before |
|---|---|
| `docs/architecture/SKILL.md` | Adding files, routes or dependencies; static-export rules |
| `docs/config-and-content/SKILL.md` | Changing text, config, feature flags, navigation, adding a page |
| `docs/sections/SKILL.md` | Building or editing any page section or page (index of per-section docs) |
| `docs/catalogs/SKILL.md` | Consultations (prices, durations), remedies, reviews, WhatsApp booking links |
| `docs/design-system/SKILL.md` | Styling, colours, themes, fonts, logo, animation |
| `docs/i18n/SKILL.md` | Anything language-related (en / hi / mr) |
| `docs/backend/SKILL.md` | The Hono backend in `supabase/functions/` |
| `docs/seo/SKILL.md` | Metadata, sitemap, robots, structured data |
| `docs/deployment/SKILL.md` | Cloudflare, environment variables, go-live |
| `docs/supabase/SKILL.md` | Database, auth, storage, cron |
| `docs/astro-engine/SKILL.md` | Kundli / milan / manglik / panchang / rashifal calculations, the free tools, birth places, PDFs |
| `docs/booking-payments/SKILL.md` | Booking pages, payments (Cashfree; Razorpay's held payments), requests and confirming, rescheduling, Google Calendar, refunds |
| `docs/offers/SKILL.md` | Offers and discounts: sales, codes, the pay step's price, free requests, gateways' own offers, the dashboard's Offers pages |
| `docs/subscriptions/SKILL.md` | Subscription plans and credits: plans, assigning, booking a consultation with a credit, the dashboard's Plans pages, the client's account view, expiry emails |
| `docs/dashboard/SKILL.md` | Siddhesh's dashboard at `/dashboard/`: bookings, clients, campaigns (email marketing), notes, availability, team, consultations, which pages and sections show, reviews, settings, publishing website content |
| `docs/app/SKILL.md` | The installable app (manifest, "Get the app"), its service worker and notifications (web push, VAPID keys) |

Ground rules: Tailwind CSS **v3** classes only (no custom CSS), TypeScript with shared types in `src/types/`, Framer Motion via `m.*`, no copy hard-coded in components, everything free-tier, and `npm run check` must pass with zero lint warnings.
