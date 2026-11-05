import { getPublicEnv } from "@/config/env";
import { api } from "@/lib/api/client";
import type { Locale } from "@/types";
import { isInstalledApp } from "./install";
import { registerServiceWorker } from "./service-worker";

/**
 * The app's notifications on this device (docs/app/SKILL.md): the browser's
 * push subscription, saved for the signed-in account by the backend, which
 * then notifies it next to the emails it sends.
 *
 * - `unsupported`: this browser can't, or notifications aren't set up (no key).
 * - `needs-install`: iPhone in the browser: only the installed app can.
 * - `denied`: the visitor blocked notifications for the site.
 * - `off` / `on`: on this device, for this account.
 */
export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** The public key as the bytes `pushManager.subscribe` wants. */
const keyBytes = (key: string) => {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64 + "===".slice((base64.length + 3) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
};

/** How notifications stand on this device now. */
export const pushState = async (): Promise<PushState> => {
  if (!getPublicEnv().vapidPublicKey) return "unsupported";
  if (!supported()) return isIos() && !isInstalledApp() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const registration = await registerServiceWorker();
  if (!registration) return "unsupported";
  return (await registration.pushManager.getSubscription()) ? "on" : "off";
};

/** Asks permission, subscribes this device and saves it for the account. */
export const turnOnPush = async (token: string, locale: Locale): Promise<PushState> => {
  const key = getPublicEnv().vapidPublicKey;
  if (!key || !supported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const registration = await registerServiceWorker();
  if (!registration) return "unsupported";
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  const json = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api.pushSubscribe({ subscription: { endpoint: json.endpoint, keys: json.keys }, locale }, token);
  return "on";
};

/** Stops notifications on this device. */
export const turnOffPush = async (token: string): Promise<PushState> => {
  const registration = await registerServiceWorker();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await api.pushUnsubscribe({ endpoint: subscription.endpoint }, token).catch(() => undefined);
    await subscription.unsubscribe();
  }
  return "off";
};
