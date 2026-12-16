# Marketing: saved links with their own results

`/dashboard/marketing/` and `/dashboard/marketing/link/?id=…`. Built 2026-12-16 (migration `20261222090000_marketing_links.sql`); the plan and its decisions: [utm-tracking-plan.md](utm-tracking-plan.md) section 5. How the website reads a link's tags: [insights-tracking.md](insights-tracking.md) → Where a visit came from.

Siddhesh makes a link for each place he posts (Instagram bio, a story, Google listing, a visiting card…), posts it, and sees what it brought: visits, people who looked at consultations, WhatsApp chats and calls, bookings and (owners) money.

**Who:** owners and the team. The team sees everything except money (null from the database) and email campaigns (Campaigns is owner-only). Links are never deleted, only archived.

## A link

A row of `marketing_links`. Its `id` is 6 characters (`new_link_id()`, alphabet `abcdefghjkmnpqrstuvwxyz23456789`, no look-alikes) and goes in the link as `utm_id`:

```
https://vidhilikhit.in/hi/services/career-consultation/?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026&utm_content=story&utm_id=k7m2qd&code=DIWALI
```

`linkUrl(link, siteUrl)` in `src/lib/marketing/links.ts` builds it: the page in its language, then source, medium, campaign, content, the ID and the optional offer code (`?code=`, which the website keeps out of the address-bar cleaning and fills in at the pay step, and adds to WhatsApp booking messages as "Offer code: …").

| Column | From |
|---|---|
| `place` | The New link tile (`LINK_PLACES` in `src/config/marketing.config.ts`), which fills in `source`, `medium` and `content` the same way every time. **Other** asks for the source (cleaned by `cleanSource`, so `IG` → `instagram`) |
| `occasion` / `campaign` | As typed ("Diwali 2026"), and as a word for the link (`diwali-2026`, `cleanWord`). Links with the same word group together |
| `page`, `lang` | Step 2: home `/`, consultations `/services/`, a consultation `/services/<slug>/`, a free tool `/<tool>/` (`LINK_TOOLS`); English, Hindi or Marathi |
| `offer_code` | Optional, from Offers (codes that are running or coming up; owners only, `loadOfferCodes()`) |
| `created_by`, `created_by_name` | Set by the database from the signed-in person (`marketing_link_guard`) |
| `archived_at` | Archive / Bring back (with Undo) |

**A posted link never changes under anyone.** Once a link has visits, the guard trigger refuses any change to place, source, medium, content, campaign, page, language or offer code (`link_in_use`); the name and occasion can always change (the occasion's word in the link then stays as it was). The ID and maker can never change. Edit shows the lock and why.

## The Marketing page

`MarketingPage.tsx`, one call: `marketing_overview(p_days)` (7, 30 or 90 days, or null for ever; 30 at first) returns `{ owner, links[], emails[] }`, each card with its numbers for the period and a 30-day `spark`.

- **Cards** (`LinkCard.tsx`): the platform's colour band and mark (`platforms.tsx`), place, name, occasion, badges, the mini funnel (visits → chats → bookings, `funnelWidths`), money (owners) and the 30-day line, one tip when something's off, and **Copy / QR / Share**. The name opens the link's story.
- **Best first** (`rankLinks`): bookings, then chats, then visits, then the newest.
- **Badges** (`badgesOf`): 🔥 Top link (most bookings in the period, only when one booked), New (first 7 days), Quiet for 14 days (no visit for 14 days). Numbers in `MARKETING_RULES`.
- **One tip** (`tipOf`): no visits after 2 days ("has it been posted?"); 20+ visits but no chats (add an offer code, or if it has one, open a consultation's page instead); 3+ chats but no bookings counted (paste the client's website code into New booking).
- **Filter chips**: All, each platform that has a link, Email (owners, when a campaign went out), Archived (when there are any).
- **By occasion** switch: groups with their totals (`groupByOccasion`), the best group first, "No occasion" last.
- **Email cards** (owners, `EmailCard`): every campaign that went out (sending, sent or cancelled after some went), with the same funnel, Open the campaign, and its story.
- **Empty page**: the four starter links (`STARTER_LINKS`: Instagram bio, Google listing, print, WhatsApp status), each made in one tap, opening the home page in English.

## New link

`NewLinkSheet.tsx` in a `Sheet` (`ui/Sheet.tsx`: a bottom sheet on phones, a centred card on computers), with progress dots:

1. **Where will you post it?** Nine place tiles with their marks, and the starter links a tap away above them. Other asks where.
2. **Which page opens?** Picture cards (home, consultations, a consultation, a free tool), then the consultation or tool, then the language.
3. **Name it.** The name follows the place and occasion until it's typed (`suggestedName`: "Instagram story · Diwali 2026"); the occasion with past ones as chips (`occasionsOf`); the offer code; and the finished link shown live.

Then **Ready!**: the branded QR, the link, Copy / QR / Share, and where to paste it (the place's own tip, `marketing.places.<key>.tip`), with Done and Make another. Shared form pieces: `LinkFormParts.tsx` (`PagePicker`, `OccasionField`, `CodePicker`, `LinkPreview`, `Chip`). What gets saved: `fieldsFor()` in `src/lib/marketing/cards.ts`.

## A link's story

`LinkStoryPage.tsx`, one call: `marketing_link_story(p_link, p_days)` (null when there's no such link, or it's an email and they're on the team).

- Header: mark, name, place and occasion; Copy / QR / Share, Edit (`EditLinkSheet.tsx`), Archive / Bring back with Undo. An email's story offers Open the campaign instead.
- **What it brought**: visits → looked at consultations → chats → bookings, each as a share of visits with "{n} stopped here" (`storySteps`), and money (owners).
- **Each day**: visits and chats (`SeriesChart` from Insights); a bar a week past 92 days (`storyChart`).
- **What they looked at** (pages named by `pageNameOf`), **Where they're from** (cities), **Who they are** (new vs been before, phone / tablet / computer).
- **Bookings it brought** (20 newest, each opening the booking; amounts for owners).
- **Just now**: the latest visits' steps, anonymous (new visitor or someone, city, what they did, how long ago; `agoText`).
- **The link**: what it opens, its tags, who made it and when, the offer code, the link.
- **About these numbers**: how each number is counted (`marketing.story.aboutLines`). Change a rule in SQL → change its words.

## Email campaigns

Campaign emails tag their links to the website when sent (`emailTags()`: `utm_source=email&utm_medium=email&utm_campaign=<subject as a word>&utm_id=em-<first 8 of the campaign's ID>`; TS `emailLinkId` = SQL `email_link_id()`). The view `marketing_link_ids` puts saved links and campaigns that went out in one list, so both count the same way. A sent campaign's page shows **From this email** (`campaigns/CampaignResults.tsx`: visits, chats, bookings, money, ever; See its story).

## QR and print card

`src/lib/marketing/qr.ts` and `QrSheet.tsx`: `qrcode-generator` (MIT, pinned 2.0.4, loaded only when a QR is shown) makes the modules with high error correction (H, about 30% can be covered); our code draws them: indigo rounded dots, rounded eyes, and the gold logo (`/brand/logo-mark-gold.svg`) in a ringed square in the middle (`logoHole`). Downloads: the QR alone (1024 px PNG) and a print card (1200 × 1600: "Scan to book a consultation", the QR, the website, the logo; the dashboard's fonts). File names from the link's name (`fileNameOf`). Share uses the phone's own share sheet (`navigator.share`), else copies.

## How the numbers are counted

- **Visits** come from `site_visits.link` (the `utm_id` the website read). The sweep's `tidy_insights()` rolls each day into `marketing_link_days` (`roll_link_day()`: visits, visitors, new visitors, looked at consultations, booking pages, chats, and `{key: count}` maps of pages, consultations, cities and devices), so the numbers update every few minutes and stay after visits are deleted at 90 days.
- **Looked at consultations**: visits with the consultations list, a consultation or a booking page. **Chats**: visits that tapped WhatsApp or Call.
- **Bookings**: a booking counts for the **last saved link before it** (`booking_link()`: the visitor's visits while they're kept, else the booking's copied journey), so all links' bookings add up to the real number. Only bookings that went through count (awaiting approval, confirmed, completed, no-show). While booking is on WhatsApp, a booking has a journey only when the team pastes the client's website code into New booking.
- **Money**: what the money ledger says each counted booking brought (owners only).
- The live feed reads the latest 12 visits' events (last 90 days).

## Files

| Path | What |
|---|---|
| `src/app/dashboard/marketing/page.tsx`, `marketing/link/page.tsx` | Thin routes; pass the consultations' English names |
| `src/components/dashboard/marketing/` | `MarketingPage`, `LinkCard` (+ `EmailCard`, `storyHref`), `NewLinkSheet`, `EditLinkSheet`, `LinkFormParts`, `LinkStoryPage`, `QrSheet` (+ `useBrandedQr`, `QrPicture`), `parts` (`Sparkline`, `MiniFunnel`, `LinkActions`, `countWith`), `platforms` (`PLATFORM_STYLE`, `PlatformMark`) |
| `src/components/dashboard/campaigns/CampaignResults.tsx` | "From this email" on a sent campaign's page |
| `src/components/dashboard/ui/Sheet.tsx` | The dialog sheet |
| `src/config/marketing.config.ts` | Places and their tags, starter links, tools, periods, badge and tip rules |
| `src/lib/marketing/cards.ts` | The page's rules (pure, tested in `cards.test.ts`) |
| `src/lib/marketing/links.ts` | `linkUrl`, `taggedLink`, `emailTags`, `emailLinkId` (tested) |
| `src/lib/marketing/qr.ts` | The QR's drawing and downloads (tested in `qr.test.ts`) |
| `src/lib/dashboard/marketing-links-data.ts` | Reads and writes straight to Supabase under row-level security |
| `src/types/marketing.ts` | The types |
| `src/content/dashboard.json` → `marketing` | Every word, checked by `dashboard.schema.ts` |
| `supabase/migrations/20261222090000_marketing_links.sql` | Table, guard, days, view, functions; tested in `supabase/tests/marketing-links.test.ts` |
