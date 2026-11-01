---
name: vidhilikhit-dashboard
description: Siddhesh's dashboard at /dashboard (owner and admins, English) — the sidebar and phone tab bar, booking requests to confirm with clashes, confirm at another time, reschedule, decline, cancel and refund, the bookings list and a booking's page, Availability (weekly hours, session rules, time off, live preview), Team (access and booking emails), Rashifal (own readings and the generator's sentences), toasts with Undo, the save bar, access checks, and the planned modules. Use before building or changing dashboard features.
---

# Dashboard (Phase 5)

Design: `docs/PLAN.md` §10. Booking rules and the backend side: `docs/booking-payments/SKILL.md`.

## Frame

- **Computers (from `lg`):** a sidebar (`DashboardSidebar`) with the pages in groups (Bookings: Home, Bookings, Clients, Payments; Website: Consultations, Pages, Reviews, Rashifal; Set-up: Availability, Team, Settings), a gold count of waiting requests on Bookings, the publish card, then View site and the signed-in person with Sign out.
- **Phones and tablets:** a top bar with the logo and the publish button, and a tab bar (`DashboardTabBar`) with Home, Bookings (with the count) and Clients, plus **More** (a dot when something under it is waiting), a sheet with the other pages, View site and Sign out. New pages go in `NAV` (`DashboardNav.tsx`); the first three are the tabs.
- The request count (`countRequests()`) refreshes on every page change, when the tab regains focus, and after an action (`refreshRequests()` from `useDashboard()`).
- **Toasts** (`ui/Toaster.tsx`, `useToast()`): a short message after an action, optionally with **Undo**; they stay while hovered or focused.
- **Save bar** (`ui/SaveBar.tsx`): slides up while a page has unsaved changes (Discard / Save) and asks before the tab is closed.
- **Controls** (`ui/controls.tsx`): `Switch`, `ChoiceChips` (one choice as pills), `Segmented` (two or three modes), `Panel` (a titled card).

## Pages

| Page | What |
|---|---|
| `/dashboard/` | Three counts (to confirm, sessions today, next 7 days); **Requests to confirm** (soonest deadline first), each with its actions inline; **Coming up** (today and tomorrow, Join Meet); the **Google Calendar** card |
| `/dashboard/bookings/` | Every paid booking (unfinished payments left out) in four tabs with counts: Requests, Upcoming, Past, Cancelled. Search by name, email, phone or reference across all of them. The tab is kept in `?tab=` |
| `/dashboard/booking/?id=…` | One booking: time, how its time stands, actions, what the client shared, notes for the client (sessions), contact (the name opens the client), payment and refunds, team notes, and its history. The owner's emails link here |
| `/dashboard/clients/` | Everyone who booked, by email: sessions, paid, next or last session; search; sort by recent, paid or sessions |
| `/dashboard/client/?email=…` | One client: contact, account or guest, language, totals, every booking, birth details, team notes, their reviews |
| `/dashboard/payments/` | Every payment a client made (held, charged or returned; failed or unfinished attempts aren't listed, nor are unpaid bookings anywhere in the dashboard): totals for a month (charged, refunded, kept, held now), status filters, search, details and refunds per payment, CSV |
| `/dashboard/availability/` | Weekly hours, session rules and time off, with a live preview of the times clients see, and the Google Calendar card |
| `/dashboard/team/` | Who can open the dashboard and who gets booking emails |
| `/dashboard/services/` | The consultations in website order: reorder, show or hide, feature; Add consultation |
| `/dashboard/service/?slug=…` (`?new=1`) | One consultation's price, length, booking form, life areas, picture, flags and words in each language, beside a live preview of its card |
| `/dashboard/settings/` | Business details and social profiles; the Google Calendar card; a link to Team for booking emails |
| `/dashboard/reviews/` | Client reviews: Waiting, On the website (ordered), Hidden; add one, share the review link, bring in the site's current reviews |
| `/dashboard/pages/` | **Pages in the website menu** (a switch per page that can be hidden), then every website page whose words can be edited, in groups (pages, free tools, policies), with Hidden and "Not live yet" |
| `/dashboard/page/?page=…` | One page's words in each language, its search result, its sections (reorder and hide on marketing pages), beside the live page |
| `/dashboard/rashifal/` | **Your readings** (his own reading for any rashi, day, week or month, live at once) and **Sentences** (the generator's text library in each language, live after Publish) |

**Requests and clashes.** Only confirmed sessions take a time, so several clients may request the same one. Each request shows:
- its deadline ("Confirm by …");
- **Already confirmed for {name}** when a confirmed session overlaps it (gap included): Confirm is hidden and **Confirm at another time** becomes the main button;
- **N other requests for this time**.

`requestStanding()` (`src/lib/dashboard/standing.ts`) works this out from the loaded bookings; the backend refuses a clash anyway.

**Actions** (`BookingActions.tsx`; each runs on the backend, then the page reloads):
- request: **Confirm**, **Confirm at another time** (pick from the owner's open times: no minimum notice, up to 60 days ahead, confirmed sessions, time off and busy calendar times left out), **Decline** with an optional note;
- confirmed and still to come: **Move to another time**, **Cancel and refund** (full refund).
- Moving always says "Agree the new time with the client first": the client gets an email, and the calendar invitation updates.

**The meeting card** (`MeetingCard.tsx`, on a confirmed session's page until it ends):
- with a link: the link (Copy), **Join Meet**, and **Send on WhatsApp**, which opens WhatsApp to the client with the time and Meet link in their language (`booking.meeting.message`), ready to send. Sending is one tap and free; automatic WhatsApp would need the paid Business API.
- without one (confirmed before Google Calendar was connected, or the event failed): **Add Google Meet** makes the calendar event with a Meet now (`api.addMeet`; Google invites the client), or **Paste a link** takes a Google Meet link (`meetLink()` in `src/lib/booking-rules/meet.ts` accepts only Meet links). Either way the client is emailed the link at once, and the website and dashboard show it.

### Availability

Saved straight to Supabase (`public.availability`, `public.time_off`); the backend reads them every time it works out open times, so the booking page follows at once (no rebuild). While nothing is saved, the page shows `booking.config.ts`'s values ("These are the starting hours").
- **Weekly hours** (`WeeklyHours.tsx`), Monday first: an open/closed switch per day, a timeline bar (6 am–10 pm) and the day's stretches of hours as time pairs (every 15 minutes, 5 am–11:45 pm, up to six a day). Closing a day remembers its hours for reopening. **Copy to other open days** (with Undo). Overlaps or a closing time before opening show under the day and block saving; the database checks the same (`valid_hours()`).
- **Session rules** (`SessionRules.tsx`): break after each session, start-time step, minimum notice, booking window, as pills from `availabilityChoices` (`booking.config.ts`); a saved value outside them still shows.
- Hours and rules are a draft saved together through the save bar.
- **What clients see** (`OpenTimesPreview.tsx`): the booking page's own `TimePicker`, fed the draft for a chosen consultation, using the same `openSlots()` as the backend with confirmed sessions and time off left out (Google's busy times are added by the backend only). Sticky beside the form on computers.
- **Time off** (`TimeOffCard.tsx`): added and removed at once (removal has Undo). Whole days are picked on a month (`RangeCalendar.tsx`: tap the first day, then the last; gold dots for days with bookings, hatching for days already off) and stored midnight to midnight IST; part of a day is one date with two times. Before adding, it lists the requests and sessions already in that time: time off stops only new bookings.

### Publishing (website content)

What the website shows is built from files, so changes to it are **saved as drafts** (the content store, `public.site_content`, `docs/supabase/SKILL.md`) and go live together with **Publish**:
- A draft is the smallest change from the repo's seed (`diffPatch`), so later changes to the seed still show elsewhere. Pages show the seed with their draft laid over it.
- `PublishProvider` (in the shell) knows which documents have saved changes. The sidebar's **publish card** and the phone header's **Publish** button show the count and open the **Publish sheet**: each change by name (`documentLabel`) with Discard (confirmed), and **Publish now**.
- Publish calls `POST /api/content/publish`: the backend makes every draft live (the backend's prices and names follow at once) and calls Cloudflare's deploy hook. The sheet then follows the rebuild (Saved → Building → Live) by reading `/build-info.json` every 8 s until its `contentVersion` is the new publish; it's remembered across reloads. After 10 minutes it says it's taking longer than usual; without a deploy hook it says so (`docs/deployment/SKILL.md`).
- Saving shows a toast with a **Publish** action.

### Consultations

- **List** (`ServicesPage.tsx`): each consultation's picture, name, price and length, Hidden and "Not live yet" chips; move up and down (they glide), a star to feature, a switch to show or hide (hidden ones can't be booked; bookings made stay), Edit. Saved together with the save bar into `services`.
- **Editor** (`ServiceEditor.tsx`): price (₹), length (pills or Other), what the booking form asks for, life areas, picture, shown and featured; the words in English, हिंदी and मराठी (tabs): name, short description (200 characters), paragraphs and both lists (`ListEditor`: edit, reorder, remove, add). The preview is the website's own `ConsultationCard` in the language being edited (links don't navigate). English is required; the consultations the site started with need all three languages; a new one may leave Hindi or Marathi empty ("Start from the English words"), and the site then shows English.
- **New consultation:** its web address comes from the English name (editable until saved; lowercase words and hyphens, unique). It's added at the end of the list.
- Drafts: `services` (`src/lib/dashboard/services-draft.ts` → `servicesDoc`) and `services:<lang>` (`textsDoc`).

### Pages (website words)

- **Which pages** (`src/lib/dashboard/pages.ts`): home, about, consultations, the shared words of every consultation page, remedies, reviews, contact, the free tools (Kundli, Milan, Manglik, Panchang, Rashifal and each rashi's page) and the four policies, when their feature is on. The booking and account pages aren't here (their words are the site's working labels).
- **Pages in the website menu** (`content/WebsiteMenu.tsx`, top of the list): every `canHide` page (About, Remedies, Reviews, Contact and the free tools) with "In the menu" or "Hidden from the website" and its switch. A switch saves at once into the shared `pages` draft (re-read first, so it never undoes the page editor's switch), with a toast offering Publish; after publishing the page leaves the menus, the footer, the Home tool cards and Google. Home and the consultations can't be hidden.
- **Editor** (`content/PageEditor.tsx`): language tabs (a dot marks a language with unsaved changes); **Search engines** with a Google result preview (title, address, description with its 200-character count); on the free tools and marketing pages (`canHide`), **Shown on the website** with its switch (off: after publishing, gone from every menu, the footer, the Home tool cards and Google, its address "not found"; saved into the shared `pages` document, and the list marks it Hidden); on marketing pages (`layout: true`), **Sections on this page**: every section with Shown or Hidden, its switch and up/down arrows (`LayoutList`, saved as `layout:<page>`; hidden sections stay saved and come back when switched on, in every language); then each section's words as a card that opens. Every language's changes and the layout save together with the save bar, as drafts (`page:<page>:<lang>`, the smallest change from the seed); problems are checked with the page and section schemas first and marked in red (`problemsOf`, friendly messages in `FieldEditor`).
- **Fields** (`content/FieldEditor.tsx`, rules in `src/lib/dashboard/page-form.ts`) are built from each section's zod schema (`src/components/section/schemas.ts`): text (with a count where there's a limit), several lines for longer text, links, dates, numbers, switches, lists of texts (`ListEditor`) and lists of groups (cards that open, move, go and get added, shaped like the others). Codes, picture files and enums aren't shown. Labels come from `dashboard.json` → `pages.fields` (a place-specific name like `meta.title` first), else the key spelled out.
- **Live preview** (`content/PagePreview.tsx`): the real page in a frame (same site), at computer or phone width, scaled to fit; beside the form from `xl`, a full-screen sheet below that (phones open it at phone width). It swaps the page's own words for the draft's as they're typed (matched by their live text, `changedWords`), hides hidden sections, and when a field gets focus it scrolls to its words and outlines them in gold. Links inside don't navigate. Words with `{placeholders}`, new list items and moved sections show after publishing (the preview says so).

### Clients, payments and notes

- **Clients** (`clients/ClientsPage.tsx`, sums in `src/lib/dashboard/clients.ts` → `clientsFrom`): built from the paid bookings, grouped by email (the latest booking gives the name and phone). Paid = charged minus refunded (`netPaise`); sessions = completed or past confirmed ones.
- **A client's page** (`clients/ClientDetail.tsx`, `client-data.ts`): their profile's birth details when they have an account (else a booking's), bookings in order, the team notes (each marked with its booking), and reviews they sent.
- **Payments** (`payments/PaymentsPage.tsx`, `payments-data.ts`): rows line up in columns on computers and fold on phones; a row opens to the session time, method, Razorpay id, refunds and a link to the booking. **Download CSV** saves what's shown (`paymentsCsv`): dates as "2026-10-31 22:36" India time, rupees with two decimals, a byte-order mark for Excel, and cells starting with `=`, `+`, `-` or `@` defused.
- **Team notes** (`notes/TeamNotes.tsx`): private, on a client's page (all) and a booking's (that booking's); add (also ⌘/Ctrl + Enter) and delete.
- **The notes editor** (`notes/NoteEditor.tsx`, Tiptap, loaded on demand through `NoteField`): bold, italic, a heading, bullet and numbered lists, and the writing help (below). Pasting keeps formatting: rich text from Word, Google Docs or ChatGPT (any heading becomes the notes' one heading; pasted into an empty list item it goes below the list), and plain text with WhatsApp's `*bold*`, `_italic_` and "•" lists or ChatGPT's Markdown. Notes are saved as text with a few marks (`### `, `- `, `1. `, `**bold**`, `_italic_`; `src/lib/notes/markdown.ts`, tested), so older plain notes read as before; `NoteView` (`src/components/common/NoteView.tsx`) shows them formatted here and on the client's account page, as text only (nothing in a note can run). Limits count the marks: 4,000 for team notes, 8,000 for notes to the client.
- **Notes for the client** (`notes/SessionNotes.tsx`, on confirmed and completed bookings): a note (written first in the client's language) and files (drop them in or pick; PDFs, pictures, text, 10 MB each; opened through private links). The client reads both on their account page at once; **Email the client** (`api.shareNotes`) sends "Notes from your session" in their language and shows when it was sent. Guests see them after signing in with their booking's email.

### Reviews

- **Tabs** (`reviews/ReviewsPage.tsx`): Waiting (with a gold count, also on the navigation), On the website (in website order; the first is "Shown first"), Hidden. Each card: the initial, name, town and consultation, language, **Booked** (links to the booking when the client's reference matched), how it came (website, team, old site), when, the private email, and the words with their gold highlight.
- **Actions:** Approve (or Show again), Hide, Edit, Delete (spam; confirmed; not for approved ones), and move up and down on the website tab (saved at once as positions). Edit says to fix typing mistakes only; the **highlight** is picked by selecting words in the review and tapping "Use selection" (the database also checks it's words of the review).
- **Add a review** a client sent another way: name, their words, language, consultation, town, and a box confirming their permission; it goes straight on the website list (`source: added`).
- **Bring them here**: while no review is managed in the dashboard, the site's real reviews from `src/content/reviews.json` (never samples) can be brought in, in their order (`source: imported`).
- **Ask clients for a review**: the review page's link to copy or share on WhatsApp. On a finished booking's page, **Ask for a review** opens WhatsApp to the client in their language with the link already holding their name, consultation and reference.
- Changes reach the website with Publish: the Publish sheet lists "Reviews (N changed)" when reviews were approved, hidden or edited since the last publish (`countReviewChangesSince`).

### Rashifal

The astronomy engine and every language's names and sentences load with the page (`rashifal/use-rashifal-engine.ts`, nothing else in the dashboard needs them); a period's sky is worked out once and shared by all rashis and languages.

- **Your readings** (`rashifal/ReadingsTab.tsx`, `ReadingEditor.tsx`, `rashifal-data.ts`): Day, Week or Month, stepped from now up to 30 days, 8 weeks or 3 months ahead ("Today", "Next week"…); a language (with how many he wrote in each); the twelve rashis, gold with **Yours** where he wrote one. The picked rashi shows the calculated reading (with its meters) and his own: **Start from this** copies the calculated words in, 20–3,000 characters, paragraphs split by an empty line. Saving writes `rashifal_overrides` straight to Supabase (an update when one exists, else an insert; only the text can change) and the website shows it at once, because pages fetch his readings on every visit (`docs/astro-engine/SKILL.md` → Rashifal). One written ahead says when it starts showing. **Remove mine** brings the calculated words back, with Undo. The meters, lucky colour and number always stay calculated.
- **Sentences** (`rashifal/WordsTab.tsx`, `SentenceField.tsx`, `WordsPreview.tsx`, `rashifal-words.ts`): the `rashifal.json` library a group at a time (Life areas, Moon, Nakshatra, Weekday, Week, Sun, Jupiter, Saturn, Rahu, Planet changes; `WORD_GROUPS` covers every text, tested) or found by search across groups. Lists of wordings keep 2–6. Texts with `{placeholders}` show them as chips: ticked when present, tap a missing one to put it back at the cursor; missing or misspelt placeholders, empty texts and texts over 600 characters stop the save (`wordProblems`; the placeholders are the English seed's, the same in every language). A changed sentence has **Back to the original**.
- **The preview** finds where the sentence with the cursor shows: it marks the text with an invisible character, composes today's, tomorrow's, this week's and this month's readings for each rashi (the group's own periods first) and lights up the paragraph or life-area line that carries the mark (`locateText`), scrolling the preview to it. A sentence not in any of them (another day's wording, a nakshatra not in the sky) shows filled with sample values instead. On phones the found sentence shows under the field.
- Saved as one draft per language (`rashifal:<lang>`, a patch over the seed; the Publish sheet says "Rashifal words (English)"). The build pulls published ones into `src/generated/rashifal.json` (`docs/config-and-content/SKILL.md`).

### Writing help (voice and Hindi/Marathi typing)

Every writing field in the dashboard has it: notes, Rashifal readings and sentences, page words, consultation words and lists, review words. Under a field while it's in use (`writing/SmartText.tsx`, which hides it again when the field is left; always shown under the notes editor):
- **Speak** (`writing/use-dictation.ts`): the browser's speech recogniser (Chrome, Edge, Safari; none in Firefox, where the mic doesn't show) in English, हिंदी or मराठी (`en-IN`, `hi-IN`, `mr-IN`), typed at the cursor with what's being heard shown meanwhile. Spoken "full stop", "comma", "question mark", "new line" (and their Hindi and Marathi words) become punctuation; English sentences start with a capital (`spokenText`, `joinDictated`; tested). Chrome sends the audio to Google to recognise it. The site's `Permissions-Policy` allows the microphone on `/dashboard/*` only (`public/_headers`).
- **abc → हिंदी / मराठी** (`writing/use-writing.ts`, `src/lib/notes/transliterate.ts`): in a Hindi or Marathi field, an English-letter word becomes Devanagari when it ends (space, Enter, punctuation): "namaste" → नमस्ते. Spellings for the word being typed show as chips (tap one), the word just changed can be re-spelt or put back in English, Esc keeps a word in English, and links, emails, codes and `{placeholders}` are left alone. Spellings come from Google's input tools (free, no key, cached; not an official API, so if it can't be reached the words stay as typed). On by default; the chip switches it off on this device.
- **Writing in** (notes only): English, हिंदी or मराठी for both the mic and the typing; notes to a client start in the client's language.

### Settings

Phone and WhatsApp (`PhoneField`, "Same as the phone number"), email, address and social profiles (https links, one per network) are saved as the `site` draft (`SettingsPage.tsx`) and appear across the website after Publish (footer, contact page, WhatsApp buttons, structured data; the welcome email uses the published WhatsApp number). Social profiles show in the footer.

### Team

From `public.team()` (names, booking emails, last sign-in) and `admin_emails`:
- the **owner** adds someone (email, optional name), then gets a card with the sign-in link to copy or send on WhatsApp; renames anyone, turns anyone's **booking emails** on or off, and removes admins (with a confirmation);
- an **admin** sees the team and can change only their own name and booking emails;
- owners are set in the SQL editor (`docs/supabase/SKILL.md`). Booking emails go to everyone with them on (by default the owners).

## Files

| Path | What |
|---|---|
| `src/app/dashboard/layout.tsx` | Its own root layout (no site header or footer), `noindex`, the shell |
| `src/app/dashboard/page.tsx`, `src/app/dashboard/<page>/page.tsx` | Thin routes, one per page above; they pass what the build knows (English consultation names, seed reviews, the English Rashifal labels) |
| `src/components/dashboard/DashboardShell.tsx` | The access check, the frame, toasts; `useDashboard()` (session, token, first name, email, role, words, `refreshRequests`) |
| `DashboardNav.tsx` | `NAV`, the sidebar and the phone tab bar with the More sheet |
| `DashboardHome.tsx`, `BookingsList.tsx`, `BookingDetail.tsx` | The booking pages |
| `RequestCard.tsx` (+ `StandingChips`), `BookingActions.tsx` (+ the time picker panel), `CalendarCard.tsx`, `parts.tsx` (status pill, contact buttons, details, notices) | Booking pieces |
| `availability/` | `AvailabilityPage`, `WeeklyHours`, `SessionRules`, `OpenTimesPreview`, `TimeOffCard`, `RangeCalendar` |
| `team/TeamPage.tsx` | The Team page |
| `services/` | `ServicesPage`, `ServiceEditor`, `ListEditor` |
| `reviews/ReviewsPage.tsx` | The Reviews page |
| `clients/`, `payments/`, `notes/` | `ClientsPage`, `ClientDetail`; `PaymentsPage`; `TeamNotes`, `SessionNotes`, `NoteField` (lazy) + `NoteEditor` |
| `MeetingCard.tsx` | A confirmed session's meeting link: Join, Copy, Send on WhatsApp; Add Google Meet or paste a link |
| `writing/` | `SmartText` (a field with the writing help), `WritingBar`, `use-writing` (letters to Devanagari), `use-dictation` (voice) |
| `content/` | `PagesList`, `WebsiteMenu`, `PageEditor`, `FieldEditor`, `PagePreview` |
| `settings/SettingsPage.tsx` | The Settings page |
| `rashifal/` | `RashifalPage`, `ReadingsTab`, `ReadingEditor`, `WordsTab`, `SentenceField`, `WordsPreview`, `use-rashifal-engine` |
| `publish/` | `PublishProvider` (`usePublish()`), `PublishControls` (sheet, sidebar card, phone button, `documentLabel`) |
| `ui/` | `Toaster`, `SaveBar`, `controls` |
| `src/components/dashboard/dashboard.schema.ts` + `src/content/dashboard.json` | Every word (English only), checked by `npm test` |
| `src/lib/dashboard/dashboard-data.ts` | Booking reads (admins see everything under row-level security), `loadActiveBetween`, `countRequests` |
| `src/lib/dashboard/availability-data.ts`, `team-data.ts`, `content-data.ts` | Availability, team and content store reads and writes |
| `src/lib/dashboard/services-draft.ts` | Consultations ⇄ their draft documents |
| `src/lib/dashboard/reviews-data.ts` | Reviews: read, change, order, add, delete, counts |
| `src/lib/dashboard/clients.ts`, `client-data.ts`, `payments-data.ts`, `notes-data.ts` | Client sums and the CSV; one client; payments with bookings and refunds; team notes, session notes and files |
| `src/lib/dashboard/pages.ts`, `page-form.ts` | The editable pages; fields from schemas, blank items, changed words, problems |
| `src/lib/content/page-seeds.ts`, `page-schema.ts`, `page-layout.ts` | Page seed files (client-safe), the page schema, section order and visibility (shared with the build) |
| `src/lib/dashboard/rashifal-data.ts`, `rashifal-words.ts` | His own readings; the sentences editor's groups, placeholder checks and where a sentence shows (pure, tested) |
| `src/lib/dashboard/hours.ts` | Clock times, weekday names, India dates |
| `src/lib/dashboard/standing.ts` | Clashes and other requests for a time |
| `src/lib/notes/markdown.ts`, `editor-doc.ts`, `dictation.ts`, `transliterate.ts` | Note text ⇄ blocks ⇄ the editor's document; spoken punctuation; English letters to Hindi and Marathi (pure, tested; the last fetches spellings) |
| `src/lib/booking-rules/availability.ts` | Checks and merges saved availability (shared with the backend) |
| `src/types/dashboard.ts` | `DashboardBooking`, `BookingHistoryEntry`, `DashboardRefund`, `RequestStanding`, `TeamMember`, `SavedAvailability`, `WrittenReading` |

The time picker is the booking page's `TimePicker`, with labels from `dashboard.json` → `time`.

## Access

- Signing in happens on the account page: signed out, the dashboard links to `/en/account/?next=<this page>` and comes back.
- The shell asks `my_role()`; clients see "This page is for Siddhesh and his team". This only picks the screen: row-level security decides what can be read and written, and every backend admin route checks `is_admin()` again.
- Owners and admins see an **Open dashboard** button on their account page, and a **Dashboard** link in the website's header (computers) and menu (phones): the account page and the dashboard note `staff` in the device's sign-in note (`rememberProfile`, `rememberStaff` in `src/lib/account/me.ts`). It only shows the link; the dashboard checks the role itself.

## Rules

- English only, one content file; no copy in components (the content test checks every booking-history kind has a line).
- Times are always India time (`IST` in `parts.tsx`, helpers in `hours.ts`).
- Reads go straight to Supabase. Settings an admin may change (availability, time off, team, content drafts) are written straight to Supabase under row-level security; anything with money, Google, email or rebuilding the site goes through the backend (`api.confirmBooking`, `rescheduleBooking`, `declineBooking`, `ownerTimes`, `google*`, `publish`).
- The dashboard loads Framer Motion's layout features (`LazyMotion` with `domMax` in the shell), so lists can reorder smoothly (`m.li layout`).
- Changes that are saved say so in a toast; anything removable offers Undo.

## Still to build (PLAN §10)

The modules of PLAN §10 are built. The booking's history shows the emails the sweep sends ("Reminder emailed to the client", "Review request emailed to the client"; `docs/booking-payments/SKILL.md`).
