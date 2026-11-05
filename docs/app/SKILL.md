---
name: vidhilikhit-app
description: The installable app (PWA) and its notifications — the manifest and icons, the "Get the app" button and its install steps, the service worker, web push (VAPID keys, encryption, who gets which notification), the push_subscriptions table and routes, and how to set it up per environment. Use before changing the app, its install button or any notification.
---

# The app and its notifications

The website installs as an app: on Android and computers with one tap, on iPhone through Share → Add to Home Screen. It is the same website (no store, no separate code), so every deploy updates the app too. Signed-in people can turn on notifications on each device.

## Pieces

| Piece | Where |
|---|---|
| Manifest (name, icons, colours, opens at `/`) | `src/app/manifest.ts` → `/manifest.webmanifest` (linked on every page by Next) |
| Icons (192, 512, maskable 512, status-bar badge) | `public/app/`, made by `node scripts/build-app-icons.mjs` from `src/app/icon.svg` |
| iPhone home-screen title | `appleWebApp` in `buildSiteMetadata` and the dashboard layout's metadata |
| Service worker: shows notifications, opens the page when tapped; caches nothing | `public/sw.js` (served `no-cache`, `public/_headers`); registered by `src/lib/app/service-worker.ts` |
| Install prompt store (`installed` / `prompt` / `ios` / `manual`) | `src/lib/app/install.ts`; started on every page by `AppSetup` (in `Providers`) |
| "Get the app" button and its steps sheet | `src/components/common/app/InstallApp.tsx`: footer, the menu sheet, the account page, the dashboard's sidebar and More sheet |
| Notifications switch | `src/components/common/app/PushToggle.tsx` + `src/lib/app/push.ts`: the account page, the dashboard's Home |
| Words | `ui.json` → `app` (en/hi/mr, `AppLabels`); `dashboard.json` → `app` (English) |

**The button:** where the browser has its own install window (Chrome, Edge), it opens that; on iPhone and in other browsers it shows the steps. It hides once the site runs as the installed app. Chrome may not offer its window until the visitor has used the site a little; the steps sheet covers that case.

## Notifications (web push)

Standard web push, free: no Firebase account, no paid service. The browser's own push service (Google's, Apple's, Mozilla's) delivers messages the backend encrypts for that one device.

- **Turning on** (signed in): the browser asks permission, subscribes with the site's public key, and `POST /api/push/subscribe` saves the device for the account, with its language. `POST /api/push/unsubscribe` turns it off. Both need the visitor's access token.
- **Sending** (`supabase/functions/_shared/push/`): `push.ts` sends next to the emails the backend already sends (`notifyClient` / `notifyStaff` in `booking-service.ts`). `webpush.ts` does the encryption (RFC 8291, `aes128gcm`) and the VAPID signature (RFC 8292) with Web Crypto only, so it runs on Supabase and in the Node tests. A device the push service says is gone (404/410) is forgotten. Failures are logged and never undo a booking.
- **Who gets what** (words: `push/push-copy.ts`):
  - the team (every device of someone on the Team list that turned them on; English): new request, client cancelled, client changed their details, payment link paid. No amounts.
  - a client (their own devices, in the language the device was using): confirmed, meeting link added, new time, declined or cancelled, refund on its way, reminder before the session, notes shared. Guests (no account) get emails only.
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
