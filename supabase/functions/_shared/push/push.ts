import { bookingLocale, formatWhen, serviceName, type BookingLocale, type ServiceNames } from "../emails/booking-emails.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import type { createDb } from "../supabase.ts";
import { clientPushCopy, staffPushCopy, type ClientPushKind, type StaffPushKind } from "./push-copy.ts";
import { encryptForBrowser, fromBase64Url, vapidAuthorization } from "./webpush.ts";

type Db = ReturnType<typeof createDb>;

/** A device that turned notifications on (`public.push_subscriptions`). */
type SubscriptionRow = { id: string; user_id: string; email: string; endpoint: string; p256dh: string; auth: string; locale: string };

/** What the service worker shows (`public/sw.js`): `url` is a page of this site, opened when tapped. */
export type PushMessage = { title: string; body: string; url: string; tag: string };

/** The booking fields a notification needs. */
type PushBooking = { id: string; user_id: string | null; service_slug: string; starts_at: string; contact_name: string };

/** A browser's subscription as `PushSubscription.toJSON()` gives it. */
export type BrowserSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

const text = new TextEncoder();
const q = encodeURIComponent;
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

/**
 * The app's notifications (docs/app/SKILL.md): devices that turned them on
 * are kept per account, and the backend notifies them next to the emails it
 * already sends - the team about requests, cancellations, changed details and
 * paid links; a client about their own bookings. Needs `VAPID_PUBLIC_KEY` and
 * `VAPID_PRIVATE_KEY`; without them nothing is sent. Never throws: a
 * notification that fails mustn't undo a booking. A device the push service
 * says is gone (404/410) is forgotten.
 */
export const createPush = (env: BackendEnv, fetcher: Fetch, db: Db, now: () => number = Date.now) => {
  const keys = { publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey };
  const configured = Boolean(keys.publicKey && keys.privateKey);
  const subject = env.siteUrl.startsWith("https://") ? env.siteUrl : "mailto:no-reply@vidhilikhit.in";

  const deliver = async (row: SubscriptionRow, message: PushMessage) => {
    try {
      const body = await encryptForBrowser(text.encode(JSON.stringify(message)), fromBase64Url(row.p256dh), fromBase64Url(row.auth));
      const response = await fetcher(row.endpoint, {
        method: "POST",
        headers: {
          Authorization: await vapidAuthorization(row.endpoint, keys, subject, now()),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: "86400",
          Urgency: "high",
        },
        body,
      });
      if (response.status === 404 || response.status === 410) await db.remove(`push_subscriptions?id=eq.${q(row.id)}`);
      else if (!response.ok) console.error(`push to ${new URL(row.endpoint).host} failed (${response.status})`);
    } catch (error) {
      console.error("push failed", error);
    }
  };

  /** Every device of the people in `admin_emails` matching `where` (a PostgREST filter, or none) who turned notifications on. */
  const toAdmins = async (where: string, message: PushMessage) => {
    const team = await db.select<{ email: string }>(`admin_emails?select=email${where}`);
    if (team.length === 0) return;
    const list = team.map((row) => `"${row.email.toLowerCase()}"`).join(",");
    const rows = await db.select<SubscriptionRow>(`push_subscriptions?select=*&email=in.(${q(list)})`);
    for (const row of rows) await deliver(row, message);
  };

  /** Every device of everyone on the team who turned notifications on. */
  const toTeam = (message: PushMessage) => toAdmins("", message);

  /** Every device of the owners who turned notifications on (money: never the rest of the team). */
  const toOwners = (message: PushMessage) => toAdmins("&is_owner=eq.true", message);

  const words = async (booking: PushBooking, locale: BookingLocale, names: () => Promise<ServiceNames>) => ({
    service: serviceName(booking.service_slug, locale, await names()),
    when: formatWhen(booking.starts_at, locale),
    name: booking.contact_name.split(" ")[0] ?? booking.contact_name,
  });

  return {
    configured,

    /** A device turns notifications on (it moves to this account if another had it). */
    subscribe: async (user: { id: string; email: string }, subscription: BrowserSubscription, locale: string, userAgent: string) => {
      await db.remove(`push_subscriptions?endpoint=eq.${q(subscription.endpoint)}`);
      await db.insert("push_subscriptions", {
        user_id: user.id,
        email: user.email.toLowerCase(),
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        locale: bookingLocale(locale),
        user_agent: userAgent.slice(0, 300),
      });
    },

    /** A device turns them off. */
    unsubscribe: async (userId: string, endpoint: string) => {
      await db.remove(`push_subscriptions?user_id=eq.${q(userId)}&endpoint=eq.${q(endpoint)}`);
    },

    /** The booking's client, on each device they turned notifications on from (guests have none). */
    toClient: async (booking: PushBooking, kind: ClientPushKind, names: () => Promise<ServiceNames>) => {
      if (!configured || !booking.user_id) return;
      try {
        const rows = await db.select<SubscriptionRow>(`push_subscriptions?select=*&user_id=eq.${q(booking.user_id)}`);
        for (const row of rows) {
          const locale = bookingLocale(row.locale);
          const copy = clientPushCopy[locale][kind];
          const values = await words(booking, locale, names);
          await deliver(row, {
            title: fill(copy.title, values),
            body: fill(copy.body, values),
            url: `/${locale}/book/status/?id=${booking.id}`,
            tag: `booking-${booking.id}`,
          });
        }
      } catch (error) {
        console.error(`push ${kind} failed`, error);
      }
    },

    /** Everyone on the team who turned notifications on, on each such device. */
    toStaff: async (booking: PushBooking, kind: StaffPushKind, names: () => Promise<ServiceNames>) => {
      if (!configured) return;
      try {
        const values = await words(booking, "en", names);
        await toTeam({
          title: fill(staffPushCopy[kind].title, values),
          body: fill(staffPushCopy[kind].body, values),
          url: `/dashboard/booking/?id=${booking.id}`,
          tag: `staff-${booking.id}`,
        });
      } catch (error) {
        console.error(`staff push ${kind} failed`, error);
      }
    },

    /** A client by their email (a plan has no booking), on each device they turned notifications on from; `make` words it in the device's language. */
    toEmail: async (email: string, make: (locale: BookingLocale) => PushMessage) => {
      if (!configured) return;
      try {
        const rows = await db.select<SubscriptionRow>(`push_subscriptions?select=*&email=eq.${q(email.toLowerCase())}`);
        for (const row of rows) await deliver(row, make(bookingLocale(row.locale)));
      } catch (error) {
        console.error("push to a client's email failed", error);
      }
    },

    /** A message about money, to the owners' devices only. */
    toOwnersMessage: async (message: PushMessage) => {
      if (!configured) return;
      try {
        await toOwners(message);
      } catch (error) {
        console.error("owners push failed", error);
      }
    },

    /** An urgent Insights alert, to the devices of everyone on the team with Urgent alerts on (Team page). */
    toUrgentMessage: async (message: PushMessage) => {
      if (!configured) return;
      try {
        await toAdmins("&urgent_push=eq.true", message);
      } catch (error) {
        console.error("urgent push failed", error);
      }
    },

    /** A message that isn't about one booking (a payment that didn't go through), to the same devices. */
    toStaffMessage: async (message: PushMessage) => {
      if (!configured) return;
      try {
        await toTeam(message);
      } catch (error) {
        console.error("staff push failed", error);
      }
    },
  };
};

export type Push = ReturnType<typeof createPush>;
