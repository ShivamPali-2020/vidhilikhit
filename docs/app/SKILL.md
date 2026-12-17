---
name: vidhilikhit-app
description: The installable app (PWA) and its notifications - the manifest and icons, the "Get the app" button and its install steps, the service worker, web push (VAPID keys, encryption, who gets which notification), the push_subscriptions table and routes, and how to set it up per environment. Use before changing the app, its install button or any notification.
---

# The app and its notifications

The website installs as an app: on Android and computers with one tap, on iPhone through Share → Add to Home Screen. It is the same website (no store, no separate code), so every deploy updates the app too. Signed-in people can turn on notifications on each device.

## Pieces

| Piece | Where |
|---|---|
| Manifest (name, icons, colours, opens at `/`, `related_applications` naming itself) | `src/app/manifest.ts` → `/manifest.webmanifest` (linked on every page by Next) |
| Icons (192, 512, maskable 512, status-bar badge) | `public/app/`, made by `node scripts/build-app-icons.mjs` from `src/app/icon.svg` |
| iPhone home-screen title | `appleWebApp` in `buildSiteMetadata` and the dashboard layout's metadata |
| Service worker: shows notifications, opens the page when tapped; caches nothing | `public/sw.js` (served `no-cache`, `public/_headers`); registered by `src/lib/app/service-worker.ts` |
| Install prompt store (`installed` / `unavailable` / `prompt` / `steps`) and which steps to show (`supportFor`, `stateFrom`, `installHelp`; tested in `install.test.ts`) | `src/lib/app/install.ts`; started on every page by `AppSetup` (in `Providers`) |
| "Get the app" button and its steps sheet | `src/components/common/app/InstallApp.tsx`: the home page's hero (an app strip under the stats, `beforeLoad` so it's in the page's HTML), footer, the menu sheet, the account page, the dashboard's sidebar and More sheet |
| Notifications switch | `src/components/common/app/PushToggle.tsx` + `src/lib/app/push.ts`: the account page, the dashboard's Home |
| Words | `ui.json` → `app` (en/hi/mr, `AppLabels`): `guides` (the steps for each browser), `endings` (Chrome/Edge's last step per computer system), `textComputer`; `dashboard.json` → `app` (English, the same shape) |

**The button and the hero's strip show only where the site can really be installed, and isn't already.** `supportFor(userAgent)` in `install.ts` decides from the user agent (tested with real ones for each phone, tablet, computer and browser in `install.test.ts`), and `stateFrom` turns that into the button's state:

| Device | Browser | What "Get the app" does |
|---|---|---|
| iPhone / iPad | Safari (any version) | steps `iosSafari`: Share → Add to Home Screen → Add (Apple allows no install window) |
| iPhone / iPad | Chrome, Edge, Firefox, Opera on iOS 16.4+ | steps `iosOther`: Share by the address bar → Add to Home Screen |
| Android phone / tablet | Chrome, Edge, Opera, Brave | its own install window; until it's offered, steps `android` |
| Android | Samsung Internet | its window, or steps `samsung` (☰ → Add page to → Home screen) |
| Android | Firefox | steps `firefoxAndroid` (⋮ → Add app to Home screen) |
| Windows, Mac, Linux (Ubuntu…), Chromebook | Chrome (and Brave, Vivaldi, Chromium) / Edge | its own window; until it's offered, steps `chrome` / `edge`, whose last step (`endings`) says where the app lands on that system: Start menu and taskbar, Applications and Launchpad, the apps list, the launcher |
| Mac | Safari 17+ | steps `macSafari` (File → Add to Dock) |
| Windows, Android | Opera on a computer, Yandex, Mi, UC, Vivo… (`ifOffered`) | nothing, unless the browser offers its own window; then the strip appears and opens it |
| any | inside Instagram, Facebook, Snapchat, LinkedIn, X, TikTok, the Google app; Android web views (`; wv)`); Firefox on a computer; Safari before 17 on a Mac; iPhone browsers other than Safari before iOS 16.4; crawlers | nothing (`unavailable`) |

**Already installed:** nothing shows inside the app (`display-mode: standalone`, also hidden by CSS before the script loads), right after installing (`appinstalled`), when Chrome or Edge say the app is on the device (`getInstalledRelatedApps`; the manifest lists itself in `related_applications`), or when it was installed from this browser before (remembered in `localStorage`, `vidhilikhit:app-installed`). If the browser offers its install window again, the app was removed: the button comes back and the memory is cleared.

The sheet says "opens in its own window" on computers (`textComputer`) and "home screen" on phones; the hero strip picks its line the same way by CSS (a mouse or trackpad: `textComputer`). Chrome may not offer its window until the visitor has used the site a little; the steps cover that. One limit: Safari 17 also runs on macOS Ventura, which lacks Add to Dock, and Safari's user agent doesn't say the macOS version.

## Notifications (web push)

Standard web push, free: no Firebase account, no paid service. The browser's own push service (Google's, Apple's, Mozilla's) delivers messages the backend encrypts for that one device.

- **Turning on** (signed in): the browser asks permission, subscribes with the site's public key, and `POST /api/push/subscribe` saves the device for the account, with its language. `POST /api/push/unsubscribe` turns it off. Both need the visitor's access token.
- **Sending** (`supabase/functions/_shared/push/`): `push.ts` sends next to the emails the backend already sends (`notifyClient` / `notifyStaff` in `booking-service.ts`). `webpush.ts` does the encryption (RFC 8291, `aes128gcm`) and the VAPID signature (RFC 8292) with Web Crypto only, so it runs on Supabase and in the Node tests. A device the push service says is gone (404/410) is forgotten. Failures are logged and never undo a booking.
- **Who gets what** (words: `push/push-copy.ts`):
  - the team (every device of someone on the Team list that turned them on; English): new request, client cancelled, client changed their details, payment link paid, and "{name} couldn't pay" when the sweep has emailed a client who's still stuck an hour after a failed payment (`toStaffMessage`, `staffTroubleCopy`; opens the booking, or the client for a plan checkout). No amounts.
  - the owners only (`toOwnersMessage`: devices of team members who are owners): "Refund {name} by hand" when the gateway refused a refund (`ownerByHandCopy`; it has the amount, so never to the rest of the team).
  - everyone with **Urgent alerts** on (`toUrgentMessage`: `admin_emails.urgent_push`, the Team page's switch, on by default): Insights' urgent pushes from the sweep, "Payments are failing at {gateway}", "Confirm {name}'s request soon" and "No bookings for {days} days" (`urgentPushCopy`; each once, held at night except an expiring request; docs/dashboard/SKILL.md → Insights → Urgent pushes).
  - a client (their own devices, in the language the device was using): confirmed, meeting link added, new time, declined or cancelled, refund on its way, refund sent (one sent by hand, when "Tell the client" is on; `refundSent`), reminder before the session, notes shared. Guests (no account) get emails only.
- Tapping a notification opens the booking: the dashboard's booking page for the team, the status page for a client.
- **iPhone:** notifications work only in the installed app (iOS 16.4 or newer). In Safari the switch says to install first.

**Table** `public.push_subscriptions` (`20261102100000_push_subscriptions.sql`): one row per device (`endpoint` unique, `p256dh`, `auth`, `locale`, `email`, `user_id`). Backend only: the website can't read or write it (a subscription's keys let anyone message that device).

## Setting it up (per environment)

1. `node scripts/vapid-keys.mjs` (for prod: `node scripts/vapid-keys.mjs prod`). It writes `~/vidhilikhit-push.env` (only you can read it) and prints the public key. The private key is never shown.
2. `npx supabase secrets set --env-file ~/vidhilikhit-push.env --project-ref <ref>`, then `npm run functions:deploy`, then delete the file.
3. Put the printed public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY`: `.env.local` and Cloudflare's build variables. Push to rebuild.

Without the keys the app still installs; the switch stays hidden and nothing is sent. A new key pair later means every device turns notifications on again.

## Testing

`push/push.test.ts` decrypts what the backend sends with a test browser's keys and checks the VAPID signature; `supabase/tests/push-subscriptions.test.ts` checks the table is closed. In a browser, `localhost` counts as secure, so the service worker and push work on `npm run dev` too (with the public key in `.env.local`).
