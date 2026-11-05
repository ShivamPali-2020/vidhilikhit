/**
 * The app's service worker (`public/sw.js`: notifications only, no caching),
 * registered once per page load. Resolves to null where browsers have none.
 */
let registering: Promise<ServiceWorkerRegistration | null> | null = null;

export const registerServiceWorker = (): Promise<ServiceWorkerRegistration | null> => {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve(null);
  registering ??= navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error: unknown) => {
    console.error("service worker not registered", error);
    registering = null;
    return null;
  });
  return registering;
};
