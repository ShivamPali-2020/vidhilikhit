---
name: vidhilikhit-dashboard
description: Siddhesh's dashboard at /dashboard (owners and the team, English; the team sees no money) — the sidebar and phone tab bar, booking requests to confirm with clashes, confirm at another time, reschedule, decline, cancel and refund, the bookings list and a booking's page, Availability (weekly hours, session rules, time off, live preview), Team (access and booking emails), Clients and Campaigns (email marketing to subscribed clients), Pages (which pages and sections show), toasts with Undo, the save bar, access checks, and the planned modules. Use before building or changing dashboard features.
---

# Dashboard (Phase 5)

Design: `docs/PLAN.md` §10. Booking rules and the backend side: `docs/booking-payments/SKILL.md`.

## Frame

- **Owners-only pages** (`ownerOnly` in `NAV`: Campaigns, Team, Settings) leave team members' sidebar and More sheet; opened directly, `OwnerOnly` (in `DashboardShell.tsx`, wrapped around those routes) says "This page is for the owners".
- **Computers (from `lg`):** a sidebar (`DashboardSidebar`) with the pages in groups (Bookings: Home, Calendar, Bookings, Clients, Campaigns; Website: Consultations, Pages, Reviews; Set-up: Availability, Team, Settings), a gold count of waiting requests on Bookings, the publish card, then View site and the signed-in person with Sign out.
- **Phones and tablets:** a top bar with the logo and the publish button, and a tab bar (`DashboardTabBar`) with Home, Calendar and Bookings (with the count), plus **More** (Clients is under it) (a dot when something under it is waiting), a sheet with the other pages, View site and Sign out. New pages go in `NAV` (`DashboardNav.tsx`); the first three are the tabs.
- **Get the app** (`InstallApp`): in the sidebar above View site and in the More sheet; the dashboard installs as part of the same app as the website (docs/app/SKILL.md).
- The request count (`countRequests()`) refreshes on every page change, when the tab regains focus, and after an action (`refreshRequests()` from `useDashboard()`).
- **Toasts** (`ui/Toaster.tsx`, `useToast()`): a short message after an action, optionally with **Undo**; they stay while hovered or focused.
- **Save bar** (`ui/SaveBar.tsx`): slides up while a page has unsaved changes (Discard / Save) and asks before the tab is closed.
- **Controls** (`ui/controls.tsx`): `Switch`, `ChoiceChips` (one choice as pills), `Segmented` (two or three modes), `Panel` (a titled card).

## Pages

| Page | What |
|---|---|
| `/dashboard/` | Three counts (to confirm, sessions today, next 7 days); **New booking**; **Requests to confirm** (soonest deadline first), each with its actions inline; **Waiting for payment** (payment links the team sent, with their deadlines); **Coming up** (today and tomorrow, Join Meet); **Notifications on this device** (`PushToggle`: new requests, cancellations, changed details and paid links; docs/app/SKILL.md); the **Google Calendar** card |
| `/dashboard/calendar/` | The bookings as a calendar (Calendar, below) |
| `/dashboard/bookings/` | Every booking (a client's unfinished payments left out; the team's payment links stay) in four tabs with counts: Requests, Upcoming (links waiting for payment too), Past, Cancelled (unpaid links too). Search by name, email, phone, reference or coupon across all of them. A table on computers (client, when, consultation, status, amount for owners, reference), with pages and rows per page (Long lists); the title, search and tabs stay at the top. **New booking**. The tab and page are kept in `?tab=` and `?page=` |
| `/dashboard/booking/new/` | **New booking** for a client who called or wrote (`new-booking/NewBooking.tsx`): find a past client (fills their details, language and last birth details) or type a new one; any consultation, hidden ones marked; an open time (owner rules: no minimum notice, 60 days ahead) or **Another time** (any date and time, IST); their details (optional, by what the consultation asks); payment **Already paid** (amount, default the price), **Free**, or **Payment link** (amount, pay by in 1 h … 2 days, never later than an hour before the session); a note for the history; "Email the client". `?email=` starts with that client (a client's page links here). Then the booking's page |
| `/dashboard/booking/?id=…` | One booking: time, how its time stands, actions, what the client shared (**Change details**: the account page's editor, `EditBookingDetails` with `team`, for the consultation's form; nothing required, no WhatsApp number, the client isn't emailed; "Changed by the team · …"), notes for the client (sessions), contact (the name opens the client), payment and refunds (owners; the team sees the payment's state in words only, "Amounts and refunds are for the owners"), a failed attempt's reason ("The client's last payment failed: …"), the payment in plain words ("Paid · you receive it when you confirm", "Paid · received", "Going back to the client (not confirmed)"…), every payment step in the history (`docs/booking-payments/SKILL.md`), team notes, and its history as a stepper (`BookingHistory.tsx`, oldest first, the newest ringed): a tick for steps forward, a cross for failures (payment failed, couldn't receive the payment, refund failed, payment couldn't start) with **Failed** beside the line and the reason under it in red, a stop sign where the booking or its payment ended, a dot otherwise (`historyTone` in `src/lib/dashboard/history.ts`, tested). "Booked by the team" on the team's own; a payment link not paid yet shows `PaymentLinkCard` (the client's booking page link, Send on WhatsApp in their language, Copy, the deadline, Cancel booking); a session paid directly or free offers **Cancel session** (nothing refunded on the site) instead of Cancel and refund. The owner's emails link here |
| `/dashboard/clients/` | Everyone who booked, by email: sessions, paid (owners), next or last session; search; sort by recent, paid (owners) or sessions. Owners: a **Subscribed** label and a filter (Everyone / Subscribed / Not subscribed), and **Choose clients to email** (tick any client but those who unsubscribed, **Write them an email** opens a new campaign for them) |
| `/dashboard/client/?email=…` | One client: contact, account or guest, language, totals (paid: owners), every booking, birth details, team notes, their reviews. Owners: **Offers and festival greetings** (`clients/ClientMarketing.tsx`: subscribed or not, how it last changed, a switch through `set_subscription()`, then **Campaigns they got**, each opening that campaign with their own copy); **Edit details** (`clients/EditClient.tsx`): name, email, WhatsApp number and the language of their emails, saved on every booking of theirs (`api.updateClient`); a corrected email moves their bookings (and the team's notes) to it and the page follows |
| `/dashboard/availability/` | Weekly hours, session rules and time off, with a live preview of the times clients see, and the Google Calendar card |
| `/dashboard/team/` | Owners only. Who can open the dashboard (Owner or Team badge), who gets booking emails, and what each role may do |
| `/dashboard/services/` | The consultations in website order: reorder, show or hide, feature; Add consultation (owners; team members see the list and edit the words only) |
| `/dashboard/service/?slug=…` (`?new=1`) | One consultation's price, length, booking form, life areas, picture, flags and words in each language, beside a live preview of its card |
| `/dashboard/settings/` | Owners only. Business details and social profiles; **How clients book** (`settings/HowClientsBook.tsx`, docs/booking-payments/SKILL.md → How clients book: **WhatsApp**, or **Online with Razorpay / Cashfree**, each gateway with Keys not set / Test keys / Live and what it does with a request Siddhesh doesn't take; switched after an "are you sure?". WhatsApp ↔ online is saved as the `booking` draft and goes live with Publish ("After you publish" until then); one gateway ↔ another applies at once; who chose the gateway and when; bookings already paid keep theirs); the Google Calendar card; a link to Team for booking emails |
| `/dashboard/reviews/` | Client reviews: Waiting, On the website (ordered), Hidden; add one, share the review link, bring in the site's current reviews |
| `/dashboard/campaigns/` | Owners only. Every campaign, newest first (status, kind, when, counts), **New campaign**, and **Subscribers** (search, a switch each, how and when it last changed) |
| `/dashboard/offers/`, `/dashboard/offer/?id=…` (`?new=1`) | Owners only. Offers: sales and codes, running / coming up / ended, with uses and money; the editor starts from an idea (festival sale, campaign code, welcome, thank-you for Loyal, free for family), says the offer in one sentence, shows every consultation's new price and the website's card. See `docs/offers/SKILL.md` |
| `/dashboard/campaign/?id=…` | Owners only. One campaign: write, test, send now or schedule; read-only with its counts once scheduled or sent (see Campaigns) |
| `/dashboard/pages/` | **Pages in the website menu** (a switch per page that can be hidden), then **Sections of each page** (the marketing pages), with Hidden and "Not live yet" |
| `/dashboard/page/?page=…` | One marketing page: shown on the website (pages that can be hidden), and its sections: show, hide and order |

**Requests and clashes.** Only confirmed sessions take a time, so several clients may request the same one. Each request shows:
- its deadline ("Confirm by …");
- **Already confirmed for {name}** when a confirmed session overlaps it (gap included): Confirm is hidden and **Confirm at another time** becomes the main button;
- **N other requests for this time**.

`requestStanding()` (`src/lib/dashboard/standing.ts`) works this out from the loaded bookings; the backend refuses a clash anyway.

**Actions** (`BookingActions.tsx`; each runs on the backend, then the page reloads):
- request: **Confirm**, **Confirm at another time** (pick from the owner's open times: no minimum notice, up to 60 days ahead, confirmed sessions, time off and busy calendar times left out; or **Any time or length**, only a clash refused), **Decline** with an optional note;
- confirmed and still to come: **Move to another time** (the open times, or **Any time or length**: date, start and end, quick lengths; only a clash is refused); owners also **Cancel session**;
- owners, on any booking whose online payment was charged and isn't all refunded (a finished one too): **Refund**.
- **The refund panel** (`RefundPanel.tsx`, for Refund and for cancelling an online-paid session): what was paid and already refunded; "How much goes back?" **Full · ₹…** (what's left), **Part** (₹, checked against what's left) or, when cancelling, **Nothing**; a note for the client; **Email the client**; the button says exactly what happens ("Refund ₹1,000", "Cancel and refund ₹3,299", "Cancel without a refund"). A session paid directly or free cancels with just a note, as before.
- Moving always says "Agree the new time with the client first": the client gets an email, and the calendar invitation updates.

**The meeting card** (`MeetingCard.tsx`, on a confirmed session's page until it ends):
- with a link: the link (Copy), **Join Meet**, and **Send on WhatsApp**, which opens WhatsApp to the client with the time and Meet link in their language (`booking.meeting.message`), ready to send. Sending is one tap and free; automatic WhatsApp would need the paid Business API.
- without one (confirmed before Google Calendar was connected, or the event failed): **Add Google Meet** makes the calendar event with a Meet now (`api.addMeet`; Google invites the client), or **Paste a link** takes a Google Meet link (`meetLink()` in `src/lib/booking-rules/meet.ts` accepts only Meet links). Either way the client is emailed the link at once, and the website and dashboard show it.

### Calendar

`/dashboard/calendar/` (`calendar/CalendarPage.tsx`; the arithmetic in `src/lib/calendar/calendar.ts`, tested), for owners and the team. Our own build (Tailwind and `m.*`, no calendar library: they bring their own CSS or charge for dragging), like Google Calendar's app:
- **Views:** computers **Week** (default), Day, Month, Schedule, with a mini month and a legend at the side; phones **3 days** (default), Day, Month, Schedule, the title opening a mini month, and a floating **+** for New booking. The last view is remembered on the device (`localStorage`). Today, Earlier and Later; on phones a sideways swipe moves the days and two fingers zoom the hours. Tapping a day's header opens that day.
- **What shows** (`dayItems`, `layoutLanes`): confirmed sessions solid indigo, requests gold with their deadline, payment links dashed, the past faded, cancelled ones struck through (only with "Cancelled and declined" on). Overlapping items sit side by side. **Requests for the same time are one stacked card** ("3 requests"; "Time taken · 2 waiting" once a session is confirmed there), which opens **Who gets 10:00?**: each client with their consultation, deadline and amount (owners), **Confirm {name}** (the rest stay, marked taken), **Confirm at another time** (the booking's page), and **Decline them all** once the time is taken.
- **Behind the bookings** (the **Show** panel switches each, remembered): hours outside the weekly hours shaded; time off striped; Google Calendar's busy events hatched, its "Available" events green, busy events made here outlined, other calendars' busy times hatched without titles (`GET /admin/calendar`); **Tithi and nakshatra** in each day's header (a moon on Purnima and Amavasya, a spark on Ekadashi); **Rahu Kaal** as a soft red band. The astrology layer is worked out on the device for the Panchang's default place (`src/lib/calendar/astro-days.ts`, loaded only when switched on).
- **Today:** "N sessions today", "N requests waiting" (to the Requests tab), "Next: {name} at 5:00 pm · in 25 min" with **Join Meet** from 30 minutes before.
- **Tap a booking:** a sheet with when, what, phone, payment (owners) and a Google flag; a request's **Confirm**, **Confirm at another time**, **Decline**; a session's **Join Meet**; **Open booking**.
- **Tap empty time** (snapped to 15 minutes): how it stands (inside the hours, nothing booked or "Clashes with …", busy in Google), then **New booking** (`/dashboard/booking/new/?startsAt=`: that time, as an open time once a consultation is chosen, else "Another time"), **Time off** (30 min to the whole day, or **Custom**: any date, start and end up to a day; with a note), or a **Busy event** (owners, Google connected: written to the booking Google Calendar, so it closes booking times and shows in Google; its sheet offers **Change time**: title, date, start and end, and **Remove**). Tapping a Google event opens it in Google Calendar.
- **Change a session's time** (`MoveSheet`, with `TimeRangeFields`: date, start and end every 5 minutes, quick lengths): drag it (computers: drag; phones: press and hold, then drag), drag its bottom edge to another length (a running session too), both every 15 minutes, or tap it and **Change time**. The ghost is red where it would clash with another confirmed session (`clashFor`, gap included) or has passed. The sheet shows old → new, chips (inside the hours, clashes, busy in Google) and saves with `api.rescheduleBooking` (a new start emails the client; a new length alone updates the invitation).
- **Live** (`watchCalendar`, Supabase Realtime): a change to any booking or time off reloads what's shown on every open device (the database sends only ids and statuses on a private topic the team may hear); also when the tab is shown again. Dates are loaded as needed (`dashboard_calendar()`, at most 62 days a call) and kept while moving back and forth.
- If Google isn't connected or can't be reached, the calendar shows bookings only and says so.

### Availability

Saved straight to Supabase (`public.availability`, `public.time_off`); the backend reads them every time it works out open times, so the booking page follows at once (no rebuild). While nothing is saved, the page shows `booking.config.ts`'s values ("These are the starting hours").
- **Weekly hours** (`WeeklyHours.tsx`), Monday first: an open/closed switch per day, a timeline bar (6 am–10 pm) and the day's stretches of hours as time pairs (every 15 minutes, 5 am–11:45 pm, up to six a day). Closing a day remembers its hours for reopening. **Copy to other open days** (with Undo). Overlaps or a closing time before opening show under the day and block saving; the database checks the same (`valid_hours()`).
- **Session rules** (`SessionRules.tsx`): break after each session, start-time step, minimum notice, booking window, as pills from `availabilityChoices` (`booking.config.ts`); a saved value outside them still shows.
- Hours and rules are a draft saved together through the save bar.
- **What clients see** (`OpenTimesPreview.tsx`): the booking page's own `TimePicker`, fed the draft for a chosen consultation, using the same `openSlots()` as the backend with confirmed sessions and time off left out (Google's busy times are added by the backend only). Sticky beside the form on computers.
- **Time off** (`TimeOffCard.tsx`): added and removed at once (removal has Undo). Whole days are picked on a month (`RangeCalendar.tsx`: tap the first day, then the last; gold dots for days with bookings, hatching for days already off) and stored midnight to midnight IST; part of a day is one date with two times. Before adding, it lists the requests and sessions already in that time: time off stops only new bookings.

### Publishing (website content)

What the website shows is built from files, so changes to it are **saved as drafts** (the content store, `public.site_content`, `docs/supabase/SKILL.md`) and go live together with **Publish**:
- What's saved there: business details (`site`), consultations (`services`, `services:<lang>`), which pages show (`pages`), each page's sections (`layout:<page>`) and how clients book (`booking`, owners only). Page words and the Rashifal's sentences are in the code (`src/content/`), not the dashboard.
- A draft is the smallest change from the repo's seed (`diffPatch`), so later changes to the seed still show elsewhere.
- `PublishProvider` (in the shell) knows which documents have saved changes. The sidebar's **publish card** and the phone header's **Publish** button show the count and open the **Publish sheet**: each change by name (`documentLabel`) with Discard (confirmed), and **Publish now**.
- Publish calls `POST /api/content/publish`: the backend makes every draft live (the backend's prices and names follow at once) and calls Cloudflare's deploy hook. The sheet then follows the rebuild (Saved → Building → Live) by reading `/build-info.json` every 8 s until its `contentVersion` is the new publish; it's remembered across reloads. After 10 minutes it says it's taking longer than usual; without a deploy hook it says so (`docs/deployment/SKILL.md`).
- Saving shows a toast with a **Publish** action.

### Consultations

- **List** (`ServicesPage.tsx`): each consultation's picture, name, price and length, Hidden and "Not live yet" chips; move up and down (they glide), a star to feature, a switch to show or hide (hidden ones can't be booked; bookings made stay), Edit. Saved together with the save bar into `services`.
- **Editor** (`ServiceEditor.tsx`): price (₹), length (pills or Other), what the booking form asks for, life areas, picture, shown and featured; the words in English, हिंदी and मराठी (tabs): name, short description (200 characters), paragraphs and both lists (`ListEditor`: edit, reorder, remove, add). The preview is the website's own `ConsultationCard` in the language being edited (links don't navigate). English is required; the consultations the site started with need all three languages; a new one may leave Hindi or Marathi empty ("Start from the English words"), and the site then shows English.
- **New consultation:** its web address comes from the English name (editable until saved; lowercase words and hyphens, unique). It's added at the end of the list.
- Drafts: `services` (`src/lib/dashboard/services-draft.ts` → `servicesDoc`) and `services:<lang>` (`textsDoc`).

### Combos

Owners make combos (`docs/catalogs/SKILL.md` → Combos) from Consultations → **New combo**; they sit in the same list with a Combo badge and "N consultations", and open their own editor (`/dashboard/combo/?slug=…`; the consultation editor sends a combo there).
- **Start from an idea** (a new one): Family pack, Career + Birth chart, Marriage pack, Business pack (`dashboard.json` → `services.combo.ideas`: English name, words, ribbon, consultations, length and a ready-made form), or Start blank. "Start from an idea instead" goes back.
- **Editor** (`services/ComboEditor.tsx`): a header with the language switch (it sets the words, the form's labels and the preview) and a one-line summary that updates as he types ("Clients get 3 consultations in one 75-minute sitting for ₹9,599. That's ₹2,401 less than its worth. They'll answer 12 questions in 3 sections."). Panels: consultations in the sitting (a stepper); **Price** (Worth, optional, and the price; "Price it at 10/15/20/25% off" from Worth, **End in 99**, "Saves Y%", "₹ per consultation"); **Length** (pills or Other, and the week's longest open stretch per day from his hours, gold where it fits: "Fits on 5 of your 6 open days", or a warning when no day fits); **Booking form** (`services/FormBuilder.tsx`); **Words** (name, short description, "What's included", ribbon up to 20 characters); **On the website** (address, life areas, picture, shown, featured). Beside them: a phone showing the card or the form (try it; nothing is sent), **Ready to go live** (words, price, length fits, at least one question, Hindi and Marathi n/2), and once saved **Share** (copy the booking link, or the Consultations page while online booking is off; Send on WhatsApp; **Make a copy**, `?new=1&from=…`).
- **Form builder:** add a Date, Time, Text box, Text area or Location; **Birth details** adds a "Person N" section (Name, Date, Time and Place of birth; the first open, later ones as accordions); **Section** adds an empty one. Each question: its label in the language being edited (English shown beside the others), Required/Optional, Move to (a section or none), up and down, remove (with Undo). Each section: title, "Show as accordion", up and down, **Duplicate** (the next number: Person 2 → Person 3, new ids), remove. "N of 20 questions". Helpers: `src/lib/dashboard/combo-draft.ts` (tested).
- Team members edit a combo's words only, like a consultation's.
- **A combo booking's page** shows "Combo · N consultations in one sitting" and its answers by section; owners' refund panel suggests "1 not done · ₹…" (what was paid split evenly, `comboRefund()`). New booking lists combos and asks their questions (all optional there).

### Pages (which pages and sections show)

The words on the pages live in the code (`src/content/<lang>/*.json`); the dashboard only shows, hides and orders.
- **Which pages** (`src/lib/dashboard/pages.ts`): home, about, consultations, remedies, reviews, contact and the free tools (Kundli, Milan, Manglik, Panchang, Rashifal), when their feature is on.
- **Pages in the website menu** (`content/WebsiteMenu.tsx`, top of the list): every `canHide` page (About, Remedies, Reviews, Contact and the free tools) with "In the menu" or "Hidden from the website" and its switch. A switch saves at once into the shared `pages` draft (re-read first, so it never undoes a page's own switch), with a toast offering Publish; after publishing the page leaves the menus, the footer, the Home tool cards and Google. Home and the consultations can't be hidden.
- **Sections of each page** (`content/PageSections.tsx`, the marketing pages, `layout: true`): **Shown on the website** with its switch (pages that can be hidden; saved into the shared `pages` document), then **Sections on this page**: every section with Shown or Hidden, its switch and up/down arrows (`LayoutList`, saved as `layout:<page>`; hidden sections come back when switched on, in every language). Saved together with the save bar, as drafts that go live with Publish.

### Clients and notes

- **Clients** (`clients/ClientsPage.tsx`, sums in `src/lib/dashboard/clients.ts` → `clientsFrom`): built from the paid bookings, grouped by email (the latest booking gives the name and phone). Paid = charged minus refunded (`netPaise`); sessions = completed or past confirmed ones. Owners also load the subscribers (`marketing-data.ts`) for the label, the filter and choosing clients to email (anyone but those who unsubscribed can be ticked).
- **A client's page** (`clients/ClientDetail.tsx`, `client-data.ts`): their profile's birth details when they have an account (else a booking's), bookings in order, the team notes (each marked with its booking), and reviews they sent.
- **Team notes** (`notes/TeamNotes.tsx`): private, on a client's page (all) and a booking's (that booking's); add (also ⌘/Ctrl + Enter) and delete.
- **The notes editor** (`notes/NoteEditor.tsx`, Tiptap, loaded on demand through `NoteField`): bold, italic, a heading, bullet and numbered lists, and the writing help (below). Pasting keeps formatting: rich text from Word, Google Docs or ChatGPT (any heading becomes the notes' one heading; pasted into an empty list item it goes below the list), and plain text with WhatsApp's `*bold*`, `_italic_` and "•" lists or ChatGPT's Markdown. Notes are saved as text with a few marks (`### `, `- `, `1. `, `**bold**`, `_italic_`; `src/lib/notes/markdown.ts`, tested), so older plain notes read as before; `NoteView` (`src/components/common/NoteView.tsx`) shows them formatted here and on the client's account page, as text only (nothing in a note can run). Limits count the marks: 4,000 for team notes, 8,000 for notes to the client.
- **Notes for the client** (`notes/SessionNotes.tsx`, on confirmed and completed bookings): a note (written first in the client's language), saved for their account page, and files to attach (drop them in or pick; PDFs, pictures, text; up to 10 files and 15 MB together, checked as they're added by `attachmentProblem` in `src/lib/notes/attachments.ts`). **The files are never stored** (Supabase's free plan has 1 GB): they stay in the browser until **Email the client** (`api.shareNotes`, a form) sends "Notes from your session" in the client's language, with the note as formatted and the files attached. Only their names and sizes are kept (`session_notes.files`), listed under "Sent by email" here and as "Sent to your email on …" on the client's account page. **Email the client again** sends the note; files go again only if added again. Guests read the note after signing in with their booking's email.

### Reviews

- **Tabs** (`reviews/ReviewsPage.tsx`): Waiting (with a gold count, also on the navigation), On the website (in website order; the first is "Shown first"), Hidden. Each card: the initial, name, town and consultation, language, **Booked** (links to the booking when the client's reference matched), how it came (website, team, old site), when, the private email, and the words with their gold highlight.
- **Actions:** Approve (or Show again), Hide, Edit, Delete (spam; confirmed; not for approved ones), and move up and down on the website tab (saved at once as positions). Edit says to fix typing mistakes only; the **highlight** is picked by selecting words in the review and tapping "Use selection" (the database also checks it's words of the review).
- **Add a review** a client sent another way: name, their words, language, consultation, town, and a box confirming their permission; it goes straight on the website list (`source: added`).
- **Bring them here**: while no review is managed in the dashboard, the site's real reviews from `src/content/reviews.json` (never samples) can be brought in, in their order (`source: imported`).
- **Social accounts**: a review may come with the reviewer's account (Instagram, Facebook, YouTube, X, LinkedIn; `ReviewSocial.tsx`): the card shows it as a link with **Shown with the review** or **Only for the team**; edit or add it (cleaned from an @username or a pasted profile link, `src/lib/reviews/social.ts`).
- **Ask clients for a review**: the review page's link to copy or share on WhatsApp. On a finished booking's page, **Ask for a review** opens WhatsApp to the client in their language with the link already holding their name, consultation and reference.
- Changes reach the website with Publish: the Publish sheet lists "Reviews (N changed)" when reviews were approved, hidden or edited since the last publish (`countReviewChangesSince`).

### Client types (Loyal and tags)

For finding clients and for campaigns. Everyone on the team sees them; only owners change them. Tables: `client_loyalty`, `client_tags`, `client_tag_members` (`docs/supabase/SKILL.md`).
- **Loyal** (`src/lib/clients/loyalty.ts`, shared with the backend, tested): 10 sessions held (completed, or confirmed and over; paid online, paid directly or free; cancelled and declined never count), unless an owner decided: **Mark Loyal**, **Remove Loyal** (even at 10 or more), **Back to the count** (`set_loyalty()`).
- **Tags**: owners make their own ("VIP", "Family"…), on a client's page (**Add a tag**: an existing one or **New tag…**; names are unique ignoring capitals) or in a campaign's **Who gets it** (**New tag…**, then tick who's in it), and remove them there. **Tags (N)** on the Clients page (`TagsManager.tsx`) makes a tag (a name and **Add**), shows each tag's clients in the client picker (ticks save at once), renames, or removes one (asked first; it comes off every client, and campaigns to it go to nobody).
- **Where they show:** a **Type** panel on a client's page (`clients/ClientTypes.tsx`: Loyal with the count or "set by an owner", ten dots towards Loyal, the tags); badges on the Clients list (`ClientTypeBadges`: Loyal and up to two tags, then "+N") and a **Type** filter (All types, Loyal, each tag).
- A client's corrected email takes their tags and Loyal along (`moveClient`).

### Campaigns (email marketing)

Owners only (the database shows the team nothing). Separate from the booking emails, which never look at subscriptions. Backend: `supabase/functions/_shared/marketing/` (`docs/backend/SKILL.md`); tables: `email_subscribers`, `email_campaigns`, `email_campaign_sends` (`docs/supabase/SKILL.md`).
- **Who gets them:** **Everyone subscribed** and **Loyal clients** go only to clients who said yes: the unticked box "Send me offers, festival greetings and news by email" when booking, the **Offers and festival greetings** switch on their account page, or an owner after they agreed another way (the switch on a client's page or in **Subscribers**). Nobody starts subscribed. **A tag** and **Chosen clients** are picked by hand, so they go to everyone in them, asked or not (the user's choice, 2026-11-06), except anyone who unsubscribed: they never get a campaign again. Before the first email to someone never asked, the backend adds them to `email_subscribers` with `subscribed` null (not asked), only so their email has an unsubscribe link; the dashboard treats that like no row (`loadSubscribers` leaves it out), and their footer says Siddhesh sent it himself instead of "you said yes" (`chosenReason`).
- **The list** (`campaigns/CampaignsPage.tsx`): each campaign's subject, status (Draft, Scheduled, Sending, Sent, Stopped), kind (offer, festival greeting, newsletter, blog post, business update), when, and its counts (sent to, delivered to the email service, didn't go, unsubscribed). **New campaign** makes a draft and opens it.
- **The editor** (`campaigns/CampaignEditor.tsx`):
  - **Templates** (`CampaignTemplates.tsx`, while a new draft is empty): Festival greeting, Special offer, Newsletter, News from Siddhesh (`campaigns.editor.templates`; `{site}` becomes the website, `{lang}` and `{name}` stay for each client), or **Start blank**.
  - What it is (its kind also becomes the email's badge: "Special offer", "Festival greetings"… in the client's language).
  - The subject and the email: the notes editor with the writing help, in **campaign mode** (`NoteEditor`'s `rich`, `notes/rich-nodes.ts`): headings, lists, bold, italic, and **pictures** (shrunk in the browser to at most 1200 px wide, JPEG, about 150 KB, and stored in `campaign-images`, `src/lib/dashboard/campaign-media.ts`), **buttons** (words and a link; quick links to Consultations, the free Kundli, WhatsApp, the website, where `{lang}` opens it in each client's language), **a line across**, and **offer cards** (highlighted). Pictures, buttons and lines go after an offer card, never inside one. Saved as text (`![alt](https://…)`, `[Label](https://…){button}`, `---`, `> ` lines; `markdown.ts` with `{ rich: true }`). Web addresses become links; `{name}` becomes each client's first name, "friend" in their language without one.
  - **Attached files** (`CampaignFiles.tsx`): PDFs, pictures, text; up to 5 files and 10 MB together; stored in the private `campaign-files` only until the campaign has gone out or is stopped, then deleted by the backend (their names stay, "Sent with: …").
  - **Who gets it** (`CampaignAudience.tsx`): **Everyone subscribed**, **Loyal clients**, **A tag** or **Chosen clients**, each with a line saying who that means.
    - **A tag**: pick one, or **New tag…** (a name; the first tag is asked for straight away; a name that exists just picks that tag). Then **Who's in {tag}**: the client picker, where each tick puts a client in the tag or takes them out at once (`tagClient`), not with the save bar.
    - **Chosen clients**: the client picker (`ClientPicker.tsx`): every client (booked, said yes or no, or tagged) with **Said yes**, **Not asked** or **Unsubscribed**; search by name or email; **Everyone / Ticked**; **Tick all N shown** and **Untick all**. Unsubscribed clients can't be ticked. Picking from the Clients page fills the same list.
    - Then how many get it (a big count and a bar), who by name, and for a tag or chosen clients "N said yes to emails, M not asked" and a note that those never asked get it because they were chosen. For everyone and Loyal: "2 of 5 in this group said yes" and **N haven't said yes yet** (opens a list; **They agreed** subscribes one who agreed another way, `set_subscription()`). How many unsubscribed (never emailed). The backend works out Loyal and tags again when it sends, with the same rules (`audienceOf`).
  - When (**Now**, after an "are you sure?", or **At a time**, a date and India time within 60 days); **Send me a test** (to the owner's own inbox, marked "[Test]"), then **Your test email** (`TestDelivery.tsx`): the sender it went from (`MARKETING_FROM`) and to whom, and the email service's own log for it, read every 5 s for up to 90 s (Accepted, Delivered, Delayed, Bounced, Blocked… with the receiving server's reason), with **Check again**: a test that "sent" but never arrived says why; **Delete draft**.
  - **Preview** (`CampaignPreview.tsx`): exactly the email clients get (the backend's own `campaignEmail`, loaded on demand) in a frame without scripts, at a phone's or a computer's width, under how it reads in an inbox (sender, subject, first words).
  - Saved with the save bar; sending and testing save first. Refusals say exactly why (`campaigns.editor.problems`): the email service's own words for a failed test ("Brevo: …"), a missing attached file by name, a backend not deployed with campaigns yet, no connection.
- **Once scheduled or sent** it's read-only: **The email you sent** (the preview, first on phones), the counts (refreshing every 15 s while it goes out), **Who got it** (`CampaignRecipients.tsx`: every recipient with Sent and when, in which language, Picked by you, Failed with the email service's reason, Unsubscribed first or Waiting; filters with counts, a search past 8; **See their email** shows exactly what that client got, with their name, in their language, with their footer, and **The email everyone got** goes back; `?to=<email>` opens with one, and a client's page links there), what files went, **Unschedule to edit** (back to a draft) or **Stop sending** (the rest aren't sent). A stopped campaign can be deleted only if it emailed nobody (its pictures are in the emails it sent).
- **Sending:** the 5-minute sweep starts due campaigns and sends in batches of 40, at most `MARKETING_DAILY_LIMIT` (200) a day, so Brevo's free 300 a day leaves room for booking emails; bigger lists carry on the next day. Each subscriber's yes is checked again just before their email. Every email has an unsubscribe link (the website's `/<lang>/unsubscribe/` page: unsubscribes at once, offers "Subscribe again") and the one-click `List-Unsubscribe` header. Campaigns need only the email service, not the payment gateway's keys.
- **Keeping data small:** the email is saved as text (not HTML); attached files only until it has gone out; pictures only for campaigns that exist (a deleted draft's go; ones taken out of the text go when it's sent); who each campaign went to (`email_campaign_sends`) is kept, with the name it greeted each by, its language and whether they were picked by hand (`20261107110000_campaign_recipients.sql`; campaigns finished before it kept their counts only, and say so). The sweep tidies Storage each run (`cleanStorage` in `marketing.ts`).

### Writing help (voice and Hindi/Marathi typing)

Every writing field in the dashboard has it: notes, campaigns, consultation words and lists, review words. Under a field while it's in use (`writing/SmartText.tsx`, which hides it again when the field is left; always shown under the notes editor):
- **Speak** (`writing/use-dictation.ts`): the browser's speech recogniser (Chrome, Edge, Safari; none in Firefox, where the mic doesn't show) in English, हिंदी or मराठी (`en-IN`, `hi-IN`, `mr-IN`), typed at the cursor with what's being heard shown meanwhile. Spoken "full stop", "comma", "question mark", "new line" (and their Hindi and Marathi words) become punctuation; English sentences start with a capital (`spokenText`, `joinDictated`; tested). Chrome sends the audio to Google to recognise it. The site's `Permissions-Policy` allows the microphone on `/dashboard/*` only (`public/_headers`).
- **abc → हिंदी / मराठी** (`writing/use-writing.ts`, `src/lib/notes/transliterate.ts`): in a Hindi or Marathi field, an English-letter word becomes Devanagari when it ends (space, Enter, punctuation): "namaste" → नमस्ते. Spellings for the word being typed show as chips (tap one), the word just changed can be re-spelt or put back in English, Esc keeps a word in English, and links, emails, codes and `{placeholders}` are left alone. Spellings come from Google's input tools (free, no key, cached; not an official API, so if it can't be reached the words stay as typed). On by default; the chip switches it off on this device.
- **Writing in** (notes only): English, हिंदी or मराठी for both the mic and the typing; notes to a client start in the client's language.

### Settings

Phone and WhatsApp (`PhoneField`, "Same as the phone number"), email, address and social profiles (https links, one per network) are saved as the `site` draft (`SettingsPage.tsx`) and appear across the website after Publish (footer, contact page, WhatsApp buttons, structured data; the welcome email uses the published WhatsApp number). Social profiles show in the footer.

### Team

Owners only (the database returns nothing to team members). From `public.team()` (names, booking emails, last sign-in) and `admin_emails`:
- an **owner** adds someone (email, optional name), then gets a card with the sign-in link to copy or send on WhatsApp; renames anyone, turns anyone's **booking emails** on or off, and removes team members (with a confirmation);
- an owner makes a team member an owner (**Make owner**), another owner a team member (**Make team member**), or steps back (**Step back to team member**, then the page reloads), each asked first, through `set_owner()`; the team always keeps at least one owner (the database refuses the last one stepping back), so those buttons hide when there's only one owner;
- under the list, what each role may do;
- the very first owner is set in the SQL editor (`docs/supabase/SKILL.md`). Booking emails go to everyone with them on (by default the owners).

## Files

| Path | What |
|---|---|
| `src/app/dashboard/layout.tsx` | Its own root layout (no site header or footer), `noindex`, the shell |
| `src/app/dashboard/page.tsx`, `src/app/dashboard/<page>/page.tsx` | Thin routes, one per page above; they pass what the build knows (English consultation names, seed reviews) |
| `src/components/dashboard/DashboardShell.tsx` | The access check, the frame, toasts; `useDashboard()` (session, token, first name, email, role, `isOwner`, words, `refreshRequests`); `OwnerOnly` |
| `DashboardNav.tsx` | `NAV`, the sidebar and the phone tab bar with the More sheet |
| `calendar/` | The Calendar page: `CalendarPage.tsx` (views, data, live updates), `TimeGrid.tsx` (day, three days, week; taps, drags, swipes), `Views.tsx` (month, schedule, mini month), `Sheets.tsx` (booking, "Who gets …?", empty time with quick lengths or Custom, Google event, move), `TimeRangeFields.tsx` (date, start and end, also on a booking's Move panel), `CalendarFlagCard.tsx` (a session changed in Google, on the booking's page); `src/lib/dashboard/calendar-data.ts` |
| `DashboardHome.tsx`, `BookingsList.tsx`, `BookingDetail.tsx` | The booking pages |
| `RequestCard.tsx` (+ `StandingChips`), `BookingActions.tsx` (+ the time picker panel), `BookingHistory.tsx` (the history stepper), `CalendarCard.tsx`, `parts.tsx` (status pill, contact buttons, details, notices) | Booking pieces |
| `availability/` | `AvailabilityPage`, `WeeklyHours`, `SessionRules`, `OpenTimesPreview`, `TimeOffCard`, `RangeCalendar` |
| `team/TeamPage.tsx` | The Team page |
| `services/` | `ServicesPage`, `ServiceEditor`, `ListEditor` |
| `reviews/ReviewsPage.tsx` | The Reviews page |
| `clients/`, `notes/` | `ClientsPage`, `ClientDetail`, `ClientMarketing`; `TeamNotes`, `SessionNotes`, `NoteField` (lazy) + `NoteEditor` |
| `MeetingCard.tsx` | A confirmed session's meeting link: Join, Copy, Send on WhatsApp; Add Google Meet or paste a link |
| `RefundPanel.tsx` | Owners: how much goes back (full, part, nothing when cancelling), a note, email the client |
| `clients/EditClient.tsx` | Owners: a client's name, email, WhatsApp number and language on all their bookings |
| `writing/` | `SmartText` (a field with the writing help), `WritingBar`, `use-writing` (letters to Devanagari), `use-dictation` (voice) |
| `content/` | `PagesList`, `WebsiteMenu`, `PageSections` |
| `clients/ClientTypes.tsx`, `clients/TagsManager.tsx` | A client's Type panel (+ `ClientTypeBadges`); renaming and removing tags |
| `campaigns/` | `CampaignsPage` (+ `CampaignStatus`, the subscribers), `CampaignEditor`, `CampaignTemplates`, `CampaignAudience`, `CampaignFiles`, `CampaignPreview` |
| `settings/SettingsPage.tsx` | The Settings page |
| `publish/` | `PublishProvider` (`usePublish()`), `PublishControls` (sheet, sidebar card, phone button, `documentLabel`) |
| `ui/` | `Toaster`, `SaveBar`, `controls` |
| `src/components/dashboard/dashboard.schema.ts` + `src/content/dashboard.json` | Every word (English only), checked by `npm test` |
| `src/lib/dashboard/dashboard-data.ts` | Booking reads (the team sees every booking under row-level security; payments and amounts — `booking_amounts()` — only owners), `loadActiveBetween`, `countRequests` |
| `src/lib/dashboard/availability-data.ts`, `team-data.ts`, `content-data.ts` | Availability, team and content store reads and writes |
| `src/lib/dashboard/services-draft.ts` | Consultations ⇄ their draft documents |
| `src/lib/dashboard/reviews-data.ts` | Reviews: read, change, order, add, delete, counts |
| `src/lib/dashboard/clients.ts`, `client-data.ts`, `notes-data.ts`, `marketing-data.ts`, `client-types-data.ts` | Client sums; one client; team notes, session notes and files; subscribers and campaign drafts; tags and Loyal |
| `src/lib/dashboard/pages.ts` | The pages that can be hidden or rearranged; `humanize` for unnamed sections |
| `src/lib/content/page-seeds.ts`, `page-schema.ts`, `page-layout.ts` | Page seed files (client-safe), the page schema, section order and visibility (shared with the build) |
| `src/lib/dashboard/hours.ts` | Clock times, weekday names, India dates |
| `src/lib/dashboard/standing.ts` | Clashes and other requests for a time |
| `src/lib/notes/markdown.ts`, `editor-doc.ts`, `dictation.ts`, `transliterate.ts` | Note text ⇄ blocks ⇄ the editor's document; spoken punctuation; English letters to Hindi and Marathi (pure, tested; the last fetches spellings) |
| `src/lib/booking-rules/availability.ts` | Checks and merges saved availability (shared with the backend) |
| `src/types/dashboard.ts` | `DashboardBooking`, `BookingHistoryEntry`, `DashboardRefund`, `RequestStanding`, `TeamMember`, `SavedAvailability`, `Subscriber`, `Campaign`, `ClientTag`, `ClientTypes` |

The time picker is the booking page's `TimePicker`, with labels from `dashboard.json` → `time`.

## Access

- Signing in happens on the account page: signed out, the dashboard links to `/en/account/?next=<this page>` and comes back.
- The shell asks `my_role()`; clients see "This page is for Siddhesh and his team". This only picks the screen: row-level security decides what can be read and written, and every backend admin route checks `my_role()` again.
- **Two roles** (`20261101140000_team_role.sql`):
  - **Owners** see and do everything.
  - **Team members** (`my_role()` = `admin`) run bookings — confirm, confirm at another time, move, decline requests, book sessions (all payment kinds), meeting links, notes, Availability — and the website — consultation words, reviews, which pages and sections show, Publish. They never see money (amounts, paid totals, refunds or Razorpay details; the database returns no payments, refunds or amounts to them, so their `amountPaise` is null and the screens leave money out), nor Campaigns or who is subscribed, and they can't refund, cancel a confirmed session, edit a client's details, change prices or which consultations show, edit Settings, connect Google Calendar, or see or change the team.
- Owners and team members see an **Open dashboard** button on their account page, and a **Dashboard** link in the website's header (computers) and menu (phones): the account page and the dashboard note `staff` in the device's sign-in note (`rememberProfile`, `rememberStaff` in `src/lib/account/me.ts`). It only shows the link; the dashboard checks the role itself.

## Long lists

Every list that grows (bookings, clients, subscribers, a campaign's recipients, an offer's bookings, the client pickers) comes from the database **a page at a time**. The database does the searching, filtering, sorting and totals (`docs/supabase/SKILL.md` → Lists at scale), so it stays quick with tens of thousands of clients, and nothing is cut off at the API's 1,000 rows.

- **Bookings and Clients are tables on computers** (from `md`), with column headings. A whole row opens the booking or client; the name is its link, for the keyboard. Phones keep the cards.
- **Pages** (`ui/Pager.tsx`, `usePaging`): Rows per page (25, 50 or 100, remembered on the device per table), "51–100 of 1,240", previous, numbered pages with gaps, and next. Phones show "Page 3 of 25". The page is kept in the address (`?page=`). A new search, tab, sort or filter starts again at page 1. While the next page loads, the last one stays dimmed, so the table doesn't jump.
- **The Bookings page's top stays put** while the list scrolls: the title, search and tabs on computers, and the search and tabs (under the phone's bar) on phones. On phones each tab's count sits under its name, so all four fit.
- **Load more** (`ui/LoadMore.tsx`, "Showing 50 of 1,240") is used where a list sits inside a panel: subscribers, a campaign's recipients, an offer's bookings and the client pickers.
- **Searches** wait until typing pauses (`useDebounced`, 300 ms), then ask the database.
- **Counts on tabs and filters** come from the database too: the Bookings tabs, a campaign's Sent / Failed / Waiting, subscribers, tag sizes, Loyal.
- **Client pickers** (`campaigns/ClientPicker.tsx`) page and search too:
  - "Tick everyone matching" ticks up to 5,000, the most a campaign or offer holds.
  - For a tag, the ticks come from the database and save at once.
- **A campaign's "Who gets it"** is the database's count (`campaign_audience_summary()`), using the same rules the backend sends by. It is asked again when the choice settles, after "They agreed" and after a tag changes. It shows the first 12 names and the first 50 never asked.
- **Pages that need only some clients' tags** read just those (`loadClientTypes(emails)`), never everyone's.

## Rules

- English only, one content file; no copy in components (the content test checks every booking-history kind has a line).
- Times are always India time (`IST` in `parts.tsx`, helpers in `hours.ts`).
- A list that can grow is paged by the database (Long lists); never read a whole table into the browser.
- Reads go straight to Supabase. Settings the team may change (availability, time off, content drafts; the team list and `site` / `services` drafts are owners only) are written straight to Supabase under row-level security; anything with money, Google, email, clients' details or rebuilding the site goes through the backend (`api.confirmBooking`, `rescheduleBooking`, `declineBooking`, `refundBooking`, `updateClient`, `ownerTimes`, `google*`, `publish`).
- Money on screen goes through `amountLabel()` / `dotted()` (`parts.tsx`): a null amount (team members) is simply left out.
- The dashboard loads Framer Motion's layout features (`LazyMotion` with `domMax` in the shell), so lists can reorder smoothly (`m.li layout`).
- Changes that are saved say so in a toast; anything removable offers Undo.

## Still to build (PLAN §10)

The modules of PLAN §10 are built. The booking's history shows the emails the sweep sends ("Reminder emailed to the client", "Review request emailed to the client"; `docs/booking-payments/SKILL.md`).
