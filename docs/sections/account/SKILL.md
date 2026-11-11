---
name: vidhilikhit-section-account
description: The account page section - passwordless sign-in (email code or Google), then the client's bookings, saved kundlis and profile. Client-rendered, never indexed.
---

# Account (`account`)

Page `/account/` (`src/app/[lang]/account/page.tsx`, `noindex`, not in the sitemap). Data and security: `docs/supabase/SKILL.md`.

## Files

`src/components/section/account/`:
- `AccountSection.tsx` (server: labels, consultation names, languages)
- `AccountView.tsx` (client, via `.lazy.tsx`: picks sign-in or account, handles `?next=`)
- `SignInCard.tsx`
- `AccountHome.tsx`
- `AccountForYou.tsx`
- `AccountBookings.tsx`
- `AccountJourney.tsx` (loyalty badges + a progress ring and milestones; `docs/dashboard/SKILL.md` → Client types, `src/lib/clients/badges.ts`)
- `AccountPlans.tsx` + `PlanBookingFlow.tsx` (the client's subscription plans and booking a session with a credit; `docs/subscriptions/SKILL.md`)
- `SavedKundlis.tsx`
- `ProfileForm.tsx`
- `account.schema.ts`

## Content (`account.json`)

- `signIn`:
  - title, text, up to 3 `benefits`;
  - email and code labels, buttons and their busy states, `paste`;
  - `codeText` ("{email}"), `linkHint`, `resendIn` ("{seconds}"), `or`, `google`, `privacy`;
  - `problems` (one sentence per `SignInProblem`).
- `account`:
  - `greeting` ("{name}"), `signedInAs` ("{email}"), `signOut`, `roles`, `adminNote`, loading and error messages;
  - `forYou` (title, rashi label, links to today's reading, my Kundli and Milan, an empty line + link);
  - `bookings` (title, empty state + CTA, guest note, `reference`, Meet button, a label per booking status);
  - `kundlis` (title, empty state + CTA, open, remove);
  - `profile` (field labels, `gender` + `genders` + `genderHint`, birth-details heading and note, save states).

Also in `ui.json` → `tools.save`: the Kundli tool's **Keep your kundli** card (`common/astro/SaveKundliCard.tsx`) - title, text, CTA, reassurance, saved state, My-kundlis and booking links. It saves to `saved_kundlis`, and for a signed-out visitor it is also the entry point into creating an account (see `docs/sections/kundli-tool/SKILL.md`).

## Behaviour

- **Rendering:** the server renders a "checking" state. The session is known only in the browser, so the rest is client-side. supabase-js downloads only on this page, or when the Kundli tool's "Save my kundli" card is tapped.
- **Signed out:** heading, benefits and the form card. On phones the form comes right after the heading.
  - The email is checked roughly before asking Supabase.
  - The code goes in one field (`inputMode="numeric"`, `autocomplete="one-time-code"`), which phones can fill from the email. It submits itself at 6 digits.
  - **Paste code** (where the browser can read the clipboard) takes the first run of six digits from whatever was copied, e.g. Gmail's "Copy code".
  - **The email's Sign in button** opens this page with `#token_hash=…` (`{{ .RedirectTo }}` = the page the code was asked from, kept with `?next=`). The page signs in with it, removes it from the address, and shows `problems.linkExpired` if it was used or old. In the hash, so it never reaches a server or a link scanner.
  - "Send a new code" unlocks after 60 s, and "Use a different email" goes back.
  - "Continue with Google" uses Google's own "G" (`public/brand/google-g.svg`).
  - A failed return from Google (`?error=`, or a `?code=` that didn't sign in) shows `problems.googleFailed`, with Supabase's reason in small text under it (`reason`); the parameters are then taken out of the address.
- **Signed in:**
  1. A night-sky welcome band: initial, "Namaste, {first name}", email, a role badge for admins, and Sign out.
  2. **For you:** the person's rashi (Moon sign from their profile's birth details, `RashiGlyph`) with today's Rashifal for it, their own Kundli and Kundli Milan. Without birth details, a line pointing to the profile form.
  3. Bookings (only the person's own): by **session date & time, latest first** (`startsAt` desc); the "Upcoming" badge and cancel terms key off the session date per row. Each shows:
     - a status pill, the IST date, reference, amount and payment (held / paid / refunded / released);
     - Details (the status page), and a Google Meet button for a confirmed upcoming session;
     - on a waiting or confirmed booking still to come, a note "Need a different time? Message Siddhesh…" with **Message on WhatsApp** (the pre-filled `moveMessage` with its reference; `changeTime`, `changeTimeLink`), hidden while the cancel panel is open;
     - **Change details** (`EditBookingDetails.tsx`) until the session starts: what the booking form asked for (birth details, both people's, property or question), anything else for Siddhesh, and the WhatsApp number, with the booking page's own fields; saved through `POST /api/bookings/:id/details` (the team is emailed; the dashboard shows "Changed by the client"). Name, email and time stay (time changes go through WhatsApp);
     - **Cancel booking**, which first says what goes back under the policy (with "Ask to move it" on WhatsApp when it's under 24 h);
     - **From Siddhesh** (gold box) once he has shared notes from the session: his note (formatted as he wrote it: headings, lists, bold; `NoteView`) and one line per notes email naming the files he attached ("Sent to your email on 5 Nov: chart.pdf, remedies.pdf"): the files themselves are only in the client's email, never stored (`session_notes.body` and `.files`, read under row-level security; `loadNotes` in `account-data.ts`).

  4. **Offers and festival greetings** (right column, under the profile; `MarketingToggle.tsx`): the client's own yes or no to marketing emails (`my_marketing()` / `set_my_marketing()`, proven email only; off until they say yes). Words: `account.json` → `account.marketing`.
  5. **The app** (right column, under that): notifications on this device (`PushToggle`) and **Get the app** (`InstallApp`); docs/app/SKILL.md. Words: `ui.json` → `app`.

     Owner and admins also get an **Open dashboard** button in the welcome band: bookings are managed in `/dashboard/` (`docs/dashboard/SKILL.md`).
  4. Saved kundlis: Open goes to `/kundli/#…`; Remove.
  5. Profile: name, gender (optional: male / female toggles; Kundli Milan puts their details on that side), WhatsApp number with its country code (`PhoneField`, see `docs/design-system/SKILL.md`; saved as "+919876543210", and a number saved earlier without a code opens on India), language for emails, and own birth details. Saving also fills this device's tool forms.
  6. On load: the account claims guest bookings, copies the account's birth details to a device that has none, and remembers the person on this device (`Me`, below).
- **After signing in:** the page asks the backend for the welcome email (`askForWelcome`; sent once per account, see `docs/supabase/SKILL.md`). With `?next=` (our own paths only), the visitor goes straight there (their profile is loaded in the background for `Me`); otherwise Google's parameters are tidied out of the address.
- **Links to it:** the header's account button (a person icon, or their initial once signed in) on every screen size, and the top of the menu sheet. All are behind the `account` feature flag.

## Personal touches (`Me`)

`src/lib/account/me.ts` keeps a small note on the device - first name, initial, gender, Moon sign - written when the account loads or the profile is saved, and forgotten on sign-out. `useMe()` (`src/hooks/use-me.ts`) reads it without loading supabase-js, and only while a Supabase session is stored, so it vanishes on signing out anywhere. It is a hint for display, never for access. Used by: the header's initial, the menu sheet's greeting and "your rashi today", the home hero's greeting, the Rashifal wheel's starting rashi, the Rashifal grid's "Your rashi" badge, the "For you" card, and Kundli Milan's own side.
