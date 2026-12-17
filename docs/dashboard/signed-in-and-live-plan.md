# Signed-in visits and Live now (plan)

Status: **part A built** (2026-12-16, not deployed); **part B planned**. Once each part is built, its logic moves into [insights-tracking.md](insights-tracking.md); when both are, this page is removed.

Order of work:
1. The production release: Step 1 + Step 1.1 + Marketing.
2. **Step 1.2 = part A, signed-in visits.** It goes before Step 2 (the new Insights dashboard), so data builds up before Step 2's screens need it.
3. Step 2.
4. **Part B, Live now**, after Step 2, inside Insights and on the dashboard's Home. Insights is switched on in production by then.

Two parts:
- **A. Signed-in visits** (agreed, Step 1.2): when a client is signed in, their visits are linked to their account, so the dashboard can say who looked at what.
- **B. Live now** (agreed, after Step 2): Siddhesh sees who is on the website right now, what page they're on and how they got there.

## A. Signed-in visits (built, Step 1.2)

Built 2026-12-16, not deployed. How it works is in [insights-tracking.md](insights-tracking.md) → Signed-in visits; the client page's panel in [SKILL.md](SKILL.md) → pages (`/dashboard/client/`). Step 2 added the **Interested but didn't book** list and Signed-in clients counted once across their devices ([SKILL.md](SKILL.md) → Insights → The rules).

## B. Live now (agreed, after Step 2)

### Where it shows

- **Inside Insights:** a Live now section at the top, with the full list.
- **A card on the dashboard's Home:** "Live now · 3" with the first few rows. Tapping it opens Insights' Live now section.
- No page or menu item of its own. Owners and the team see it; there's no money in it.

### What Siddhesh sees

- **A count:** "3 people on the website now", with a green pulse.
- **A list, one row per visitor:**
  - who: the client's name when signed in (part A), else "A visitor from Pune"
  - the page they're on now, how long they've been on the site, and how many pages they've seen
  - where they came from: the saved link's name ("Instagram bio"), else the source
  - phone or laptop, new or returning
  - how far they've got. Rows at the booking page, a chosen time or Pay are marked as close to booking, and a WhatsApp tap shows too.
- Rows appear when someone arrives and fade out when they leave. The list refreshes every 15 seconds while it's open.

### How it works

- **Today** a beacon goes 10 seconds after each page or step, and when the page hides. So the database already knows when someone last did something.
- **New: a tiny ping every 60 seconds while the tab is open and showing.** It keeps a reader on one long page "live".
  - Pings don't keep a visit going. After 30 minutes with no page or step, the pings stop and the visit ends as it does today.
  - A hidden tab (switched to WhatsApp, a locked phone) sends no pings.
  - Closing the page sends a last "left" beacon, so they drop off at once.
- Insights Step 3.2 added the leave time: a leave beacon moves the visit's `last_at` (`visit_left()`; [insights-tracking.md](insights-tracking.md) → When a visit starts and ends). Live now reuses it, and the journey sheet and Recent visitors' "On the site now" (`onSiteNow()`, 5 minutes) are where it plugs in.
- **Live** means seen in the last 2 minutes. The visit row gets a `seen_at` time; pings aren't steps, so they don't show in journeys or the numbers.
- **The dashboard** reads the live list from one database function (owners and the team) every 15 seconds while the page is open. It doesn't hold a constant connection, so it doesn't use up Supabase's free Realtime connections.

### Cost (free tier)

Each ping is one Cloudflare Worker request (100,000 a day free) and one Supabase function call (500,000 a month free). For example, 500 visitors a day staying 3 minutes add about 1,500 pings a day, about 45,000 a month: under a tenth of the free calls. The website gets no heavier: the ping is a few lines inside the tracker that's already there.

### Seeing yourself

Staff browsers aren't tracked. So with the dashboard signed in, you won't see yourself in Live now. To try it, open the website in a private window or on a phone that isn't signed in.

### Privacy

Nothing new is stored beyond `seen_at`: it's the same anonymous visit (named only through part A). No policy change beyond part A's line.

## Decisions

1. ~~Store who a signed-in visitor is~~ → **yes, the account's ID on visits made while signed in**; never the email, never tied to the browser (agreed).
2. ~~When~~ → **signed-in visits as Step 1.2, before Step 2; Live now after Step 2** (agreed).
3. ~~Where Live now shows~~ → **inside Insights and as a card on the dashboard's Home**; no page of its own (agreed).

## Testing

**Part B (Live now):**
- **Unit tests:**
  - pings only while showing
  - pings stop after 30 minutes idle and don't extend the visit
  - the "left" beacon
  - the live list's rows (who, page, how far, close to booking)
- **Database tests (PGlite):**
  - `seen_at` and the 2-minute window
  - the team can read the live list; others can't
- **On test:**
  1. Open the site in a private window.
  2. It shows in Live now within 15 seconds.
  3. Close the window. It's gone at the next refresh.
  4. Signed in as a client, the row shows their name.
