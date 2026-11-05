---
name: vidhilikhit-catalogs
description: The shared catalogs on the Vidhilikhit site — consultations (services with prices and durations), remedies and client reviews. Where each fact lives, how pages read them, how WhatsApp booking links are built, and how to add or change an item.
---

# Catalogs: consultations, remedies, reviews

Several pages show the same consultations, remedies and reviews, so they live in one place each instead of in page content.

| Catalog | Language-independent facts | Words (per language) | Read with |
|---|---|---|---|
| Consultations | `src/config/services.config.ts` — slug, minutes, ₹ price, life areas, icon, `featured` | `src/content/<lang>/services.json` — name, summary, description, "What you get", "Keep ready", filter labels | `getServices(locale)`, `getService(locale, slug)`, `getServicesCatalog(locale)` |
| Remedies | `src/config/remedies.config.ts` — id, related consultation | `src/content/<lang>/remedies.json` — name, tagline, description, practices | `getRemedies(locale)` |
| Reviews | — | Approved in the dashboard (`public.reviews`), fetched before the build; until any are, `src/content/reviews.json` — the client's own words, in their language (`lang`) | `getReviews()` |

- Loaders: `src/lib/catalog/get-catalog.ts`; schemas: `src/lib/catalog/schemas.ts`; types: `src/types/catalog.ts`.
- The loaders import every language's JSON, so call them **only from Server Components** (sections, pages, footer). Pass plain data to client components.
- Invalid or missing text throws and fails the build. `npm test` also checks every slug/remedy exists in all three languages and every link points to a real consultation.
- **Consultations are edited in the dashboard** (Consultations page, `docs/dashboard/SKILL.md`): prices, lengths, order, visibility, featured, life areas, what the form asks for, their words in each language, and new ones. Once published, `getServices()` lays those changes over the files (`src/lib/catalog/service-overrides.ts` for the facts, the `services:<lang>` patches for the words); hidden ones are left out of every page. A consultation added there without Hindi or Marathi words uses its English ones. The files stay the seed.
- **Reviews are managed in the dashboard** (Reviews page): clients send them through `/review/` and they wait for approval; the team approves, hides, orders, highlights a phrase, fixes typos, or adds one a client sent another way with permission. Once any review is approved there, `getReviews()` returns those (in the dashboard's order, through `approved_reviews()`), not the file's. The dashboard can bring the file's real reviews in once ("Bring them here").
- **A reviewer's social account** (optional, `src/lib/reviews/social.ts`): Instagram, Facebook, YouTube, X or LinkedIn and their username (an @username or a pasted profile link is cleaned, in the form and in the database). It shows on the review card ("Instagram · @asha.patil", a `nofollow ugc` link) only when the reviewer ticked "Show it with my review"; `approved_reviews()` gives it only then. The team always sees it, and can edit or remove it.
- Remedies still come from the files.

## Booking links (until online booking)

`serviceBookingHref(service, locale, dict)` in `src/lib/booking.ts`:
- Feature `booking` **off** (now): a `wa.me` link to Siddhesh with a message naming the consultation, length and price (`ui.json` → `booking.whatsappMessage`, placeholders `{service}`, `{duration}`, `{price}`).
- Feature `booking` **on** (Phase 4): `/book/<slug>/`.

Prices: `formatInr()` (`src/lib/format.ts`) — `₹4,999`, Western digits in every language. Durations: `formatDuration()` — "25 min" / "25 मिनट" / "25 मिनिटे".

## Common tasks

**Change a price or length**: on the dashboard's Consultations page, then Publish (the site rebuilds; the backend charges the new price at once). Editing `services.config.ts` changes the seed, which applies wherever the dashboard hasn't changed it.

**Add a consultation in code** (the dashboard's "Add consultation" needs no code):
1. Add `{ slug, durationMinutes, priceInr, categories, icon }` to `services.config.ts` (new icon → `ServiceIconName` + `components/common/ServiceIcon.tsx`).
2. Add its text under `items.<slug>` in all three `services.json` files.
3. `npm test`. Its page `/services/<slug>/`, sitemap entry and footer link appear automatically.
4. If it replaces an old Wix URL, add a 301 to `public/_redirects`.

**Add a review**: in the dashboard (Reviews → Add a review, with the client's permission), then Publish. Before any review is managed there, they're appended to `src/content/reviews.json` with the client's permission (`id`, `name`, `text`, `lang`; optional `service` slug, `place`, and `highlight` — a phrase copied exactly from `text`). Replace the `sample-*` placeholders (`"sample": true`: badge on preview builds, left out of production) as real reviews arrive. Never invent or edit reviews to sound better. Reviews show in file order: the first six on the home and About pages, all of them on `/reviews/`.

**Change a remedy's linked consultation**: edit `relatedService` in `remedies.config.ts`.

## Rules

- Real facts only: no invented ratings, counts or testimonials.
- Remedies copy stays responsible: no guaranteed results; tantra is described only in its sattvik, protective sense.
- Slugs are permanent URLs. Renaming one needs a redirect.
