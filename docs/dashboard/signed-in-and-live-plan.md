# Signed-in visits and Live now (plan)

Status: **planned, nothing built** (2026-12-16). Once each part is built, its logic moves into [insights-tracking.md](insights-tracking.md); when both are, this page is removed.

Order of work:
1. The production release: Step 1 + Step 1.1 + Marketing.
2. **Step 1.2 = part A, signed-in visits.** It goes before Step 2 (the new Insights dashboard), so data builds up before Step 2's screens need it.
3. Step 2.
4. **Part B, Live now**, after Step 2, inside Insights and on the dashboard's Home. Insights is switched on in production by then.

Two parts:
- **A. Signed-in visits** (agreed, Step 1.2): when a client is signed in, their visits are linked to their account, so the dashboard can say who looked at what.
- **B. Live now** (agreed, after Step 2): Siddhesh sees who is on the website right now, what page they're on and how they got there.

## A. Signed-in visits (agreed, Step 1.2)

### What it gives

Today a visit is anonymous until the person books; the booking then carries their journey ([insights-tracking.md](insights-tracking.md) → Bookings and their journey). What's missing is the signed-in client who looks around and doesn't book.

- **A client's page** in the dashboard gets **Recent visits**: "Looked at Career consultation twice this week, opened the booking page, didn't book."
- **Live now** (part B, after Step 2) shows the client's name instead of "A visitor from Pune".
- **Step 2** gets an **Interested but didn't book** list: known clients to follow up on WhatsApp.
- One person counts once, even on a phone and a laptop.

### Rules

1. **The visit stores the account's ID, never the email.** The dashboard looks the name and email up from the client's profile. The email stays in one place, so a changed email or a deleted account leaves no old copy in the analytics (India's DPDP Act: keep the least, erase cleanly).
2. **Only visits while signed in.** A visit counts as theirs if they were signed in during it (one sitting, at most 30 minutes idle). The browser's visitor ID isn't tied to them: family members often share a phone, and their browsing mustn't show under this client's name. Earlier anonymous visits stay anonymous, and so do visits after signing out.
3. **The server decides who it is**, from the signed-in session. An account ID sent by the browser is never trusted, so nobody can put visits under a client's name.
4. **Kept like every visit:** the visit's detail for 90 days. The daily summary (`site_days`, 5 years) never holds who.
5. **A deleted account** removes the link from its visits (they become anonymous).
6. **Staff are still never tracked.**
7. **Who sees it:** owners and the team (the team already sees clients; there's no money in it).

### Privacy policy

One line in en, hi and mr: "When you're signed in, your visits are linked to your account, so we can help you better. They're kept for 90 days."

### Limits

- Few visitors sign in: booking works without an account, and production books over WhatsApp. It mostly covers existing clients checking their bookings, plans or saved kundlis, which is the group where knowing who it is helps most.
- It's the first analytics that names someone before they book, so it stays at the account ID and 90 days.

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

**Part A (signed-in visits):**
- **Database tests (PGlite):**
  - the account is taken from the session, not the beacon
  - a deleted account unlinks its visits
  - the team can read a client's recent visits
- **On test:** sign in as a client (not staff) in a private window and browse. The client's page lists the visit.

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
