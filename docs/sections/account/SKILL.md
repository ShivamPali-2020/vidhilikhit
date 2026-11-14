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
- `AccountHero.tsx` (the `NightBand` welcome banner + live Cosmic Pulse tiles)
- `AccountOverview.tsx` (the Overview tab's Next-session spotlight + balanced 2-column Bento grid)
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
  1. A night-sky Cosmic Hero (`AccountHero`, `NightBand`): initial + optional Moon-sign crest, "Namaste, {first name}", email, role badge, Book a session + Sign out, and live Cosmic Pulse tiles (Rashi / add birth details, next session, plan credits, loyalty journey) plus **Open dashboard** for owners/admins.
  2. Workspace tabs (`Overview`, `Bookings`, `Plans` when they have plans, `Saved kundlis`, `Details & alerts`), synced with URL hashes (`#plans`, `#bookings`, `#kundlis`, `#details`).
  3. **Overview** (`AccountOverview`): Next-session (or latest shared-notes) spotlight on top, then a balanced 2-column Bento grid pairing **For you**, **Your journey**, active **Your plans** summary, and recent **Saved kundlis** (or **My bookings** summary).
  4. **Bookings** (`AccountBookings`): filter tabs (`Upcoming`, `Completed & notes`, `Past & incomplete`, `All`) with counts, Next-session spotlight on the first Upcoming page (kept out of the paged list and counted as item 1 of its "showing N of M" line, so the tab count and the page total agree), and a 2-column card grid on laptop paged from the database (**10 per page** via `my_bookings_page()`, with `my_bookings_summary()` driving counts, hero spotlight and journey standing). `Upcoming` is soonest first; `Completed`/`Past` are newest first; `All` leads with upcoming (soonest) then history (most recent first). Shows status, IST date, reference, amount/offer or Plan credit badge, payment status, Google Meet button, WhatsApp move helper, **Change details** (`EditBookingDetails.tsx`), **Cancel booking**, and **From Siddhesh** (`NoteView` + emailed files).
  5. **Plans** (`AccountPlans`): active/upcoming plans side-by-side with visual credit meters (`CreditMeter`) and **Book** / pool chooser (`PlanBookingFlow`), plus a collapsible drawer for ended/cancelled plans and **Renew** links.
  6. **Saved kundlis** (`SavedKundlis`): responsive card grid with Open (`/kundli/#…`) and Remove.
  7. **Details & alerts**: balanced 2-column split with **My details** (`ProfileForm`: name, gender, WhatsApp `PhoneField`, email language, own birth details), **Offers and festival greetings** (`MarketingToggle.tsx`), and **The app** (`PushToggle` + `InstallApp`, `docs/app/SKILL.md`).
  8. On load: the account claims guest bookings, copies the account's birth details to a device that has none, and remembers the person on this device (`Me`, below).
- **After signing in:** the page asks the backend for the welcome email (`askForWelcome`; sent once per account, see `docs/supabase/SKILL.md`). With `?next=` (our own paths only), the visitor goes straight there (their profile is loaded in the background for `Me`); otherwise Google's parameters are tidied out of the address.
- **Links to it:** the header's account button (a person icon, or their initial once signed in) on every screen size, and the top of the menu sheet. All are behind the `account` feature flag.

## Personal touches (`Me`)

`src/lib/account/me.ts` keeps a small note on the device - first name, initial, gender, Moon sign - written when the account loads or the profile is saved, and forgotten on sign-out. `useMe()` (`src/hooks/use-me.ts`) reads it without loading supabase-js, and only while a Supabase session is stored, so it vanishes on signing out anywhere. It is a hint for display, never for access. Used by: the header's initial, the menu sheet's greeting and "your rashi today", the home hero's greeting, the Rashifal wheel's starting rashi, the Rashifal grid's "Your rashi" badge, the "For you" card, and Kundli Milan's own side.
