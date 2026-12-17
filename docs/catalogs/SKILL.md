---
name: vidhilikhit-catalogs
description: The shared catalogs on the Vidhilikhit site - consultations (services with prices and durations), remedies and client reviews. Where each fact lives, how pages read them, how WhatsApp booking links are built, and how to add or change an item.
---

# Catalogs: consultations, remedies, reviews

Several pages show the same consultations, remedies and reviews, so they live in one place each instead of in page content.

| Catalog | Language-independent facts | Words (per language) | Read with |
|---|---|---|---|
| Consultations | `src/config/services.config.ts` - slug, minutes, ₹ price, life areas, icon, `featured` | `src/content/<lang>/services.json` - name, summary, description, "What you get", "Keep ready", filter labels | `getServices(locale)`, `getService(locale, slug)`, `getServicesCatalog(locale)` |
| Remedies | `src/config/remedies.config.ts` - id, related consultation | `src/content/<lang>/remedies.json` - name, tagline, description, practices | `getRemedies(locale)` |
| Reviews | - | Approved in the dashboard (`public.reviews`), fetched before the build; until any are, `src/content/reviews.json` - the client's own words, in their language (`lang`) | `getReviews()` |

- Loaders: `src/lib/catalog/get-catalog.ts`; schemas: `src/lib/catalog/schemas.ts`; types: `src/types/catalog.ts`.
- The loaders import every language's JSON, so call them **only from Server Components** (sections, pages, footer). Pass plain data to client components.
- Invalid or missing text throws and fails the build. `npm test` also checks every slug/remedy exists in all three languages and every link points to a real consultation.
- **Consultations are edited in the dashboard** (Consultations page, `docs/dashboard/SKILL.md`): prices, lengths, order, visibility, featured, life areas, what the form asks for, their words in each language, and new ones. Once published, `getServices()` lays those changes over the files (`src/lib/catalog/service-overrides.ts` for the facts, the `services:<lang>` patches for the words); hidden ones are left out of every page. A consultation added there without Hindi or Marathi words uses its English ones. The files stay the seed.
- **Reviews are managed in the dashboard** (Reviews page): clients send them through `/review/` and they wait for approval; the team approves, hides, orders, highlights phrases (up to six, each in gold), fixes typos, or adds one a client sent another way with permission. Once any review is approved there, `getReviews()` returns those (in the dashboard's order, through `approved_reviews()`), not the file's. The dashboard can bring the file's real reviews in once ("Bring them here").
- **A reviewer's social account** (optional, `src/lib/reviews/social.ts`): Instagram, Facebook, YouTube, X or LinkedIn and their username (an @username or a pasted profile link is cleaned, in the form and in the database). It shows on the review card ("Instagram · @asha.patil", a `nofollow ugc` link) only when the reviewer ticked "Show it with my review"; `approved_reviews()` gives it only then. The team always sees it, and can edit or remove it.
- Remedies still come from the files.

## Combos

A **combo** is a consultation Siddhesh sets up in the dashboard (Consultations → **New combo**, `docs/dashboard/SKILL.md` → Combos): several consultations in **one sitting** (one time, one payment, one confirm and Meet, like any booking). None come with the site, and it shows nothing about combos until one is published and shown.
- **Independent** of the single consultations: its words, price, length and form are its own; editing, hiding or removing a single never changes a combo.
- Stored with the consultations: `combo` on its entry in the `services` document (`ComboConfig` in `src/types/service.ts`: `consultations` 2–10, optional `worthInr`, `parts` and `ribbon`, and `form`), only on consultations added in the dashboard (the seed's never become combos).
- **What it covers** (`parts`, optional, up to 10 slugs): the single consultations it includes. With parts, its **Worth is their current prices added up** (`comboWorth`, only shown singles count; `withComboWorth` lays it over the catalog in `getServiceConfigs()`), so a crossed-out Worth is always a real price and follows when their prices change; typed `worthInr` is the fallback. The card lists them as chips (`partNamesOf`). Its words in `services:<lang>`: name, summary and "What's included" (`includes`); no paragraphs or "Keep ready" (`comboTextSchema`). Rules for a combo and its answers: `src/lib/combos/combo.ts` (pure, shared with the backend, tested).
- **Its form** (Siddhesh's own questions; the singles keep their four built-in forms): fields of type date, time, text, textarea or location (the Kundli tools' place search), each with a label (English required, Hindi and Marathi optional) and required or not; on their own or in sections (a title, shown open or as an accordion). At most 20 fields and 6 sections; field ids never change. Answers go in `bookings.details.answers` by field id; the booking keeps the form as it was (`bookings.combo`).
- **On the website:** a combo looks unlike a single everywhere: a gold-to-indigo frame with two cards peeking below, a **Combo · 3-in-1** badge on its top edge (and its ribbon), the consultations it covers as chips, and the **price ladder** (docs/offers/SKILL.md → Price ladder): Worth crossed out, the price it's paid at (with any sale on top), **You save ₹X · Y% off** and, when a sale also applies, a tap-to-open **How you save** (Worth → combo price → the offer → you pay; `HowYouSave`). "What's included", and Book only. On the Consultations page (`grid` layout, every consultation showing) combos get their own **Packages** band on top (a sideways row that snaps on phones), then "Single consultations"; a life-area chip shows matching combos and singles together. A **Combos** filter chip while one exists. The booking page has the indigo "3-in-1" mark in place of the icon, and its pay step the full ladder. No page of its own (`getSingleServices()` leaves combos out of `/services/<slug>/`, the related list, the sitemap, the footer, the review form and the SEO prices); its booking page `/book/<slug>/` has no consultation crumb. Its WhatsApp message ends with the details to send ("Details to send: Date of birth, …", `comboChecklist()`).
- **Offers** can be for every consultation, the single ones only, the combos only, or picked ones (`docs/offers/SKILL.md`).

## Extra questions (single consultations)

Siddhesh can add **his own questions to a single consultation**, asked after its built-in form (birth details, two people, a property or a question), with the same form builder as a combo's (Consultations → a consultation → **Extra questions**, owners).
- Stored as `questions` on the consultation's entry in the `services` document (a combo form list, `ComboFormItem[]`; `ServiceConfig.questions`), on the seed's consultations and new ones alike; never on combos (their `combo.form` is everything they ask). Saving none leaves nothing in the document.
- The built-in form stays as it is, so saved birth details, Kundli Milan's pair and the profile's birth details still fill it.
- **Booking:** the booking page asks them under "A few more questions from Siddhesh" (the live ones from the open times' answer, `form`); the backend checks them like a combo's (`checkAnswers`: only its fields, the required ones) and keeps them on the booking as `bookings.questions` (the questions as they were), with the answers in `details.answers` beside the usual details. Changing them later never garbles earlier bookings: the client's and the team's "Change details" check against the booking's own copy.
- Shown in the owner's emails (after the usual details), on a booking's page ("Your extra questions"), in New booking (all optional) and on the client's account page.

## Booking links (until online booking)

`serviceBookingHref(service, locale, dict)` in `src/lib/booking.ts`:
- Feature `booking` **off** (now): a `wa.me` link to Siddhesh with a message naming the consultation, length and price (`ui.json` → `booking.whatsappMessage`, placeholders `{service}`, `{duration}`, `{price}`). The Book button (`SaleBookLink`) carries `{...BOOKING_CHAT}`, so when tapped the message also ends with the visitor's website code ("Website code: VL-7K2QM8"), with "Offer code: DIWALI" above it when the visit's link brought a code; other WhatsApp links end with "Source: website" (docs/dashboard/insights-tracking.md → The WhatsApp ref).
- Feature `booking` **on** (Phase 4): `/book/<slug>/`.

Prices: `formatInr()` (`src/lib/format.ts`) - `₹4,999`, Western digits in every language. Durations: `formatDuration()` - "25 min" / "25 मिनट" / "25 मिनिटे".

## Common tasks

**Change a price or length**: on the dashboard's Consultations page, then Publish (the site rebuilds; the backend charges the new price at once). Editing `services.config.ts` changes the seed, which applies wherever the dashboard hasn't changed it.

**Add a consultation in code** (the dashboard's "Add consultation" needs no code):
1. Add `{ slug, durationMinutes, priceInr, categories, icon }` to `services.config.ts` (new icon → `ServiceIconName` + `components/common/ServiceIcon.tsx`).
2. Add its text under `items.<slug>` in all three `services.json` files.
3. `npm test`. Its page `/services/<slug>/`, sitemap entry and footer link appear automatically.
4. If it replaces an old Wix URL, add a 301 to `src/config/redirects.txt` (served as `/_redirects`).

**Add a review**: in the dashboard (Reviews → Add a review, with the client's permission), then Publish. Before any review is managed there, they're appended to `src/content/reviews.json` with the client's permission (`id`, `name`, `text`, `lang`; optional `service` slug, `place`, and `highlights` - phrases copied exactly from `text`, shown in gold; a single legacy `highlight` string still works and is folded into the list). Replace the `sample-*` placeholders (`"sample": true`: badge on preview builds, left out of production) as real reviews arrive. Never invent or edit reviews to sound better. Reviews show in file order: the first six on the home and About pages, all of them on `/reviews/`.

**Change a remedy's linked consultation**: edit `relatedService` in `remedies.config.ts`.

## Rules

- Real facts only: no invented ratings, counts or testimonials.
- Remedies copy stays responsible: no guaranteed results; tantra is described only in its sattvik, protective sense.
- Slugs are permanent URLs. Renaming one needs a redirect.
