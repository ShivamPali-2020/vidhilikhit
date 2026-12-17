# UTM tags: tracking plan

Status: **sections 1–5 built, not deployed** (2026-12-16): tag reading, the home jump, storing and tagged campaign emails are described in [insights-tracking.md](insights-tracking.md); the Marketing page in [marketing.md](marketing.md). Section 6 (Step 2's dashboard) is next. Once that's built, this page is removed.

Agreed:
- **Marketing page**: a dashboard page where Siddhesh saves named links and sees each one's results (section 5). It's creative and friendly: link cards, a guided New link, a story page per link, a branded QR and print card, phone sharing.
- **Tags read**: source, medium, campaign and content, plus `utm_id` for saved links; `utm_term` is skipped.
- **Short names merged**: `ig`, `insta` → `instagram` and the rest of the list in section 1 (whole word only).
- **A different tagged link starts a new visit** at once (different source, campaign or saved link); the same link again or another page doesn't.
- **The address bar is cleaned** after reading: `utm_*` tags and ad click IDs removed; an offer code (`?code=`) stays.
- **Ad click IDs** when there are no tags and no referring site: `fbclid` → `meta` (medium `social`), `gclid` / `gbraid` / `wbraid` → `google` (medium `paid`).
- **Campaign emails tagged** automatically, with results on each campaign's page (section 4).
- **Marketing page details**: owners and the team (the team sees no money); Copy link and QR download; an optional offer code from Offers (on WhatsApp booking messages too, while booking is on WhatsApp); a booking counts for the last saved link before it.
- **Release**: Step 1 + Step 1.1 (sections 1–4) + the Marketing page (section 5) go to production **together**; Step 2 (section 6) in the next release. Built in that order: Step 1.1 first, then Marketing.

UTM tags are words added to the end of a link that say where the link was posted, for example:

```
https://vidhilikhit.in/en/?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026&utm_content=bio
```

| Tag | Answers | Example |
|---|---|---|
| `utm_source` | Which place sent them | `instagram`, `youtube`, `whatsapp`, `email` |
| `utm_medium` | What kind of link | `social`, `paid`, `email`, `status`, `print` |
| `utm_campaign` | Why the link was posted | `diwali-2026`, `navratri-offer` |
| `utm_content` | Which exact link | `bio`, `story`, `reel-2026-12-14`, `visiting-card` |
| `utm_term` | The keyword of a paid search ad | (Google Ads only) |
| `utm_id` | Which saved link (section 5) | `k7m2qd` |

## What works today (Step 1)

| | Today |
|---|---|
| `utm_source` | **Kept.** It is the visit's `source` and beats the referring site. Cleaned: `Insta Bio` → `insta-bio`. |
| `utm_campaign` | **Kept** as the visit's `campaign`. |
| `utm_medium`, `utm_content`, `utm_term` | Not kept. |
| Daily summary (`site_days`, kept 5 years) | Counts sources. Doesn't count campaigns, so campaigns disappear after 90 days, except in the journeys of bookings. |
| A booking's journey | Keeps the source and campaign of the first visit and of the visit that booked. |

## Problems found

1. **Links to the home address lose their tags and the referring site.** `vidhilikhit.in/` picks a language and jumps to `/en/` (`src/app/(language-redirect)/layout.tsx`), and that jump drops everything after `?`. The next page also sees our own home page as the referring site. So `vidhilikhit.in/?utm_source=instagram` counts as `direct`. So does someone coming from Google or Instagram to the home address. This is the most important fix, because bios and posts usually link to the home address.
2. `utm_medium` and `utm_content` are dropped, so a bio link and a story can't be told apart.
3. Campaigns aren't in the daily summary (see above).
4. The same place spelled differently counts separately: `ig`, `insta` and `instagram`.
5. The tags stay in the address bar. A visitor who copies the address and sends it to a friend passes their source on, so the friend counts as `instagram` too.
6. A tagged link opened within 30 minutes of the visit starting doesn't count. The visit keeps the source it started with.
7. Ad clicks with no referring site count as `direct`. Google's `gclid` and Meta's `fbclid` in the link are ignored.
8. Links in the dashboard's own campaign emails carry no tags, so email visits mostly count as `direct`.

## The plan

### 1. Read the tags (browser)

When a visit starts (`src/lib/insights/visits.ts`, `tracker.ts`):

- Read `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_id` (the saved link, section 5), cleaned the same way as now (lowercase letters, digits, `.`, `-`, `_`; source up to 40 characters, the others up to 60). `utm_term` is skipped (decision 1).
- **Common short names are merged**, only when they're the whole word:

  | Typed | Becomes |
  |---|---|
  | `ig`, `insta` | `instagram` |
  | `fb` | `facebook` |
  | `yt` | `youtube` |
  | `wa` | `whatsapp` |
  | `gmb`, `gbp` | `google-business` |
  | `mail`, `newsletter` | `email` |

  Anything else stays as typed.
- **The source**, in this order:
  1. `utm_source`.
  2. The referring site, as today. The home address passes on the real one (section 2).
  3. An ad click ID: `gclid`, `gbraid` or `wbraid` → `google` with medium `paid`; `fbclid` → `meta` (Facebook or Instagram: Meta adds it to links from both).
  4. `direct`.
- **The medium**: `utm_medium` when tagged. Otherwise it's worked out from the source:
  - `search`: google, search
  - `social`: instagram, facebook, youtube, whatsapp, x, linkedin, pinterest, telegram, meta
  - `ai`
  - `referral`: any other site
  - empty for `direct`

  The dashboard can then group visits into channels: search, social, ads, email, AI, other sites, direct.
- **A different tagged link starts a new visit.** If a link's source, campaign or saved link differs from the current visit's, a new visit begins at once, without waiting for 30 quiet minutes. Google Analytics does the same.
- **The address bar is cleaned** right after reading: the `utm_*` and click-ID words are removed (`history.replaceState`). The page doesn't reload, and copied addresses no longer carry the tags. An offer code (`?code=DIWALI`) is left alone.

### 2. Fix the home address jump

In `src/app/(language-redirect)/layout.tsx`:

- The jump keeps everything after `?` and `#`: `/?utm_source=instagram` → `/en/?utm_source=instagram`.
- The real referring site (Google, Instagram…) is saved for one page in `sessionStorage`. When the next page's referrer is our own home page, the tracker uses the saved one instead.
- Check on test whether the Cloudflare 301s for the old Wix addresses (`src/config/redirects.txt`, served as `/_redirects`) keep the tags. If they don't, fix them the same way.

### 3. Send and store

- The beacon gains three optional fields, `med`, `cnt` and `lnk`, next to `src` and `cmp` (`journey.ts` → `checkBeacon`). Pages still open in the old version send without them and are still accepted.
- The Worker at `/e` needs no change; it passes the beacon on as it is.
- A **new migration** (the tracking migration is already applied, so it isn't edited):
  - `site_visits.medium`, `site_visits.content` and `site_visits.link` (cleaned words, may be empty).
  - `record_visit_events()` takes and stores them. A `link` that matches no saved link is kept, but no link shows it.
  - `site_days` gains `campaigns` and `mediums`: the day's top 20 of each by visits. Campaigns then stay for 5 years.
  - In `journeys`, the first visit and the booking visit also keep their medium, content and link, plus the list of every saved link seen before the booking.
  - The tables for saved links and their daily results (section 5).
- How long it's kept doesn't change: each visit's details for 90 days, daily totals for 5 years, a booking's journey with the booking.
- `bookings.source` (from v1) stays as it is.

### 4. Tag our own links

- **Campaign emails** (dashboard → Campaigns): links to our own site (buttons and addresses in the text) get tags added when the email is sent: `utm_source=email&utm_medium=email&utm_campaign=<campaign name>&utm_id=<the campaign's link ID>`. Links to other sites and the unsubscribe link are left alone (`supabase/functions/_shared/marketing/marketing-email.ts`).
- Each campaign gets its own link ID, so **its page shows its results** the same way a saved link does: "From this email: 34 visits · 5 WhatsApp chats · 2 bookings · ₹4,200" (money for owners only). Sent campaigns also show as cards on the Marketing page (section 5).
- **Booking emails** (confirmations, reminders) aren't tagged. A client returning to their booking isn't a marketing source.

### 5. Marketing page: saved links with their own results (agreed)

A **Marketing** page in the dashboard (`/dashboard/marketing/`), in the menu next to Campaigns and Offers. **Owners and the team** (decision 9): the team can make, copy, share and archive links and sees visits, chats and bookings, but never money (₹ is owners only, as everywhere). The page should feel creative and friendly, not like a report: cards in each platform's colours, motion that's gentle (Framer Motion, `m.*`), and built phone-first.

#### The page: link cards (decision 14)

```
Marketing                                   [ + New link ]
[All] [Instagram] [WhatsApp] [YouTube] [Google] [Print] [Email]
Last 30 days ▾                               By occasion ( )

┌─ ◎ Instagram ────────────────────── 🔥 Top link ─┐
│ Diwali story                  Occasion: Diwali 2026 │
│ 142 visits → 18 chats → 5 bookings                │
│ ███████▓▓▓░░  ₹12,500           ▁▂▅▇▆▃▂           │
│ [⧉ Copy]  [▦ QR]  [↗ Share]                        │
└──────────────────────────────────────────────────┘
┌─ ✉ Email ─────────────────────── sent 2 Nov ─────┐
│ Diwali newsletter                                 │
│ 96 visits → 9 chats → 3 bookings      ₹7,400      │
└──────────────────────────────────────────────────┘
```

- **One card per link**, in its platform's colour (Instagram's gradient, YouTube red, WhatsApp green, Google blue, gold for print, indigo for email), with a platform mark.
- Each card shows a **mini funnel** (visits → chats → bookings, as a bar that narrows), ₹ for owners, and a **30-day sparkline**.
- **Copy**, **QR** and **Share** are right on the card.
- **Filter chips** by platform, plus a **period** (7 days, 30 days, 90 days, all time; 30 days by default). The best links come first.
- **Badges and tips** (decision 18):
  - Badges: "🔥 Top link" (most bookings in the period), "New" (first 7 days), "Quiet for 14 days" (no visits).
  - A friendly tip when something's off, for example "Many visits but no chats: try adding an offer code", or "No visits yet: has it been posted?".
- **Email campaigns appear as cards too** (decision 21): each sent campaign (✉ Email, its sent date) with the same funnel, under the Email chip. Tapping it opens the campaign's page; campaigns are still made and sent from Campaigns.
- **By occasion** (decisions 20 and 22): a switch groups the cards under each occasion, with combined totals, for example "✦ Diwali 2026: 420 visits · 51 chats · 14 bookings · ₹38,000". It's off by default. The word "occasion" keeps it apart from the email **Campaigns**; behind the scenes it's `utm_campaign`.
- **Archived** links sit under an "Archived" chip at the end.
- **Empty page**: a short "Make a link, post it, see what it brings" with **starter links** (decision 18): Instagram bio, Google listing, Visiting card QR and WhatsApp status, each made with one tap.

#### New link: three guided steps (decision 15)

A sheet with three steps and a progress dots row. The starter links are also offered at the top of step 1.

1. **Where will you post it?** Big tiles with the platform's mark:
   - Instagram bio
   - Instagram story
   - Instagram post or reel
   - Facebook
   - YouTube
   - WhatsApp status
   - Google listing
   - Print / QR card
   - Other

   The tile fills in `utm_source`, `utm_medium` and `utm_content`, always spelled the same way (the list lives in config).
2. **Which page opens?** Cards with a small picture of each page (home, Consultations, a consultation, a free tool) and language chips (EN / HI / MR).
3. **Name it.**
   - A suggested name ("Instagram story · Diwali") that can be changed.
   - **Occasion** (optional): pick a past one or type a new one.
   - **Offer code** (optional): picked from the codes in Offers.

   The finished link shows live underneath.

Then a **Ready!** screen: the branded QR, **Copy**, **Share** and **Download**, and a short line on where to paste it ("Paste it in your Instagram story's link sticker").

**What the offer code does.** The website already fills a code in from `?code=DIWALI` (kept for the visit, used at the pay step), so one link both tracks and applies the offer (decision 11). The address-bar cleaning leaves `?code=` alone. While booking is on WhatsApp there's no pay step, so a booking button's WhatsApp message says it instead: "Offer code: DIWALI" on the line above "Website code: VL-7K2Q" (decision 13). Siddhesh then gives the offer price in the chat.

#### A link's own page: its story (decision 17)

```
← Marketing    Diwali story · Instagram     [⧉] [▦] [↗] [✎]

 142 visits ──▶ 64 booking page ──▶ 18 chats ──▶ 5 bookings · ₹12,500
 ██████████     █████               ██           █

 Last 30 days  ▁▂▃▅▇█▆▅▃▂▂▁▁▂▃▅

 They looked at          Where from         Device
 Career      █████ 41    Pune    ████ 38    Phone    82%
 Kundli      ███ 22      Mumbai  ██ 17      Computer 18%

 Just now
 • Someone in Pune opened Career consultation · 2h ago
 • A new visitor chatted on WhatsApp · 5h ago
```

- **A big funnel**: visits → booking page → chats → bookings → ₹, with how many dropped off at each step.
- **A 30-day chart** of visits and chats.
- **What they looked at**: top pages and consultations.
- **Where they're from**: cities.
- **Who they are**: phone or computer, new or returning.
- **A live feed** of the latest steps, anonymous and city-level only ("Someone in Pune opened Career consultation · 2h ago").
- **Copy, QR, Share and Edit** at the top.

#### Copy, QR and Share (decisions 10, 16 and 18)

- **Copy** puts the link on the clipboard, with a toast.
- **QR** is branded: Vidhilikhit's indigo, rounded dots, and the gold logo in the middle. It uses high error correction, so it still scans reliably. There are two downloads:
  - **QR only** (PNG).
  - **Print card** (PNG): the QR, "Scan to book a consultation", the website and the logo, for posters, visiting cards and the desk.
- **Share** opens the phone's own share sheet (WhatsApp, Instagram…) with the link. On a computer it falls back to Copy.

#### How it works underneath

- Each link gets its own short **link ID**, which goes in the link as `utm_id`. Results are matched by that ID, so renaming a link, or two links sharing a source, never mixes up the numbers.
- **The link itself** looks like this: `https://vidhilikhit.in/en/services/?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026&utm_content=story&utm_id=k7m2qd`.
- **Which link gets a booking**: the **last** saved link the client came through before booking (decision 12). Each booking counts for one link only, so the links' totals add up to the real number of bookings.
- **Editing and archiving**:
  - A link can be **edited**: its name and occasion, but not where it points once it has visits.
  - It can be **archived**: hidden, but the link keeps working and counting.
  - Links aren't deleted, so their numbers stay true.
- **Bookings made over WhatsApp** (production's mode):
  - Chats always count for the link.
  - A booking counts only when the team pastes the client's "Website code" into **New booking → Website ref**. That links the booking to the visitor, and so to the link.
  - Otherwise the chat counts but the booking doesn't.
- **Insights doesn't have to be on**: the page works on its own, because tracking is already live.
- **Storage**:
  - `marketing_links`: id, name, place, page, language, occasion, offer code, who made it, when, archived.
  - Each email campaign also gets a link ID (section 4).
  - Daily results per link (visits, new visitors, chats, booking-page visits) are rolled up by the same 5-minute sweep as `site_days`, and kept as long as the link exists.
  - Bookings and money come from the bookings' journeys.
  - The live feed reads the visits themselves, so it covers the last 90 days.
- **Libraries**: one small free QR library, loaded only on this page.

Later, if wanted:
- **Short links** like `vidhilikhit.in/go/diwali` (the Worker looks the name up and forwards with the tags).
- **What a link cost** (for paid ads), for cost per booking.

### 6. Show it (Step 2 dashboard)

Built in Step 2: [SKILL.md](SKILL.md) → Insights → Website.

- **Where visitors came from**: channel → source → campaign → content. Each row shows visitors, WhatsApp chats, bookings and money (money from bookings' journeys).
- **Campaigns**: each campaign with its visitors, chats, bookings, money, and the first and last day it was seen.

## Naming rules for links

Lowercase, dashes instead of spaces, the same word every time.

| Tag | Use |
|---|---|
| source | `instagram`, `facebook`, `youtube`, `whatsapp`, `google-business`, `email`, `qr` |
| medium | `social` (free posts), `paid` (ads), `email`, `status` (WhatsApp status or broadcast), `listing` (Google Business), `print` |
| campaign | What and when: `diwali-2026`, `navratri-offer`. Leave it out for links that stay up (a bio). |
| content | Which link: `bio`, `story`, `post`, `reel-2026-12-14`, `visiting-card` |

## Ready-made links

These work for source and campaign **today**. Medium and content start counting once this plan is built.

They point at `/en/` on purpose: until the home address jump is fixed (section 2), links to `vidhilikhit.in/` lose their tags. Use `/hi/` or `/mr/` for Hindi or Marathi posts.

| Where | Link |
|---|---|
| Instagram bio | `https://vidhilikhit.in/en/?utm_source=instagram&utm_medium=social&utm_content=bio` |
| Instagram story for an offer | `https://vidhilikhit.in/en/services/?utm_source=instagram&utm_medium=social&utm_campaign=diwali-2026&utm_content=story` |
| Facebook page | `https://vidhilikhit.in/en/?utm_source=facebook&utm_medium=social&utm_content=page` |
| YouTube description | `https://vidhilikhit.in/en/?utm_source=youtube&utm_medium=social&utm_content=description` |
| WhatsApp status or broadcast | `https://vidhilikhit.in/en/?utm_source=whatsapp&utm_medium=status` |
| Google Business Profile (website button) | `https://vidhilikhit.in/en/?utm_source=google-business&utm_medium=listing` |
| Visiting card or poster QR | `https://vidhilikhit.in/en/?utm_source=qr&utm_medium=print&utm_content=visiting-card` |

Tagging the Google Business Profile matters: without it, those visits count as ordinary Google search.

## Privacy

The tags describe the link, not the person; no name, number or address is involved. The privacy policy (en/hi/mr) changes from "the site that sent you" to "the site or link that sent you, including the campaign words in the link".

## Testing

- **Unit tests:**
  - tags read and cleaned
  - short names merged
  - click IDs
  - medium worked out
  - a different tagged link starts a new visit
  - the address bar cleaned
  - the home address jump keeping the tags and the referring site
  - beacons with and without `med` / `cnt`
- **Database tests (PGlite):** the new columns, `site_days.campaigns` / `mediums`, and journeys keeping medium and content.
- **On test:**
  1. Open `<test site>/?utm_source=Insta&utm_medium=social&utm_campaign=Diwali 2026&utm_content=bio`.
  2. The address bar should lose the tags and land on `/en/`.
  3. Then check the row:
     ```sql
     select source, medium, campaign, content, landing from site_visits order by last_at desc limit 1;
     -- instagram | social | diwali-2026 | bio | /en/
     ```

## Decisions (all agreed)

1. ~~Which tags~~ → **source, medium, campaign and content** (agreed; `utm_term` skipped).
2. ~~Merge short names~~ → **yes** (agreed).
3. ~~A different tagged link starts a new visit~~ → **yes** (agreed).
4. ~~Clean the address bar~~ → **yes** (agreed; `?code=` stays).
5. ~~Ad click IDs~~ → **yes**: `gclid` → google (paid), `fbclid` → meta (social) (agreed).
6. ~~Tag campaign emails automatically~~ → **yes, with results on each campaign's page** (agreed).
7. ~~Link maker~~ → **Saved links with their own results** (agreed, section 5; the page is called **Marketing**, decision 19).
8. ~~When~~ → **Step 1 + Step 1.1 + Marketing in one production release, then Step 2** (agreed; Step 1.1 built first).
9. ~~Who sees Marketing~~ → **owners and the team; the team sees no money** (agreed).
10. ~~QR code download~~ → **both Copy link and QR download** on every link (agreed).
11. ~~Offer code on a link~~ → **yes, optional, picked from Offers** (agreed).
12. ~~Which link gets a booking~~ → **the last saved link before booking** (agreed).
13. ~~Offer code while booking is on WhatsApp~~ → **booking buttons' WhatsApp messages say "Offer code: DIWALI"** when the visit came with a code (agreed).
14. ~~Page layout~~ → **link cards** in platform colours with a mini funnel, ₹ and a sparkline (agreed).
15. ~~New link~~ → **three guided steps** (place tiles → page cards → name), then a Ready! screen (agreed).
16. ~~QR style~~ → **branded QR + print card** (agreed).
17. ~~Tapping a card~~ → **the link's story page** (funnel, chart, pages, cities, devices, live feed) (agreed).
18. ~~Extras~~ → **badges and tips, starter links, Share from the phone**; no booking alerts for now (agreed).
19. ~~Page name~~ → **Marketing** (agreed).
20. ~~Showing campaigns~~ → **a "By occasion" switch** with combined totals (agreed).
21. ~~Email campaigns on the page~~ → **yes, as cards** under an Email chip (agreed).
22. ~~Name for grouping links~~ → **Occasion** (stored as `utm_campaign`) (agreed).
