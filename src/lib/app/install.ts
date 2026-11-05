/**
 * Installing the site as an app (docs/app/SKILL.md). Chrome and Edge offer
 * their own install prompt (`beforeinstallprompt`), which is kept here so a
 * "Get the app" button can open it later; iPhones and other browsers only
 * install from their own menus, so the button shows the steps instead.
 * `startInstallListening()` runs once, as early as the page's script loads.
 */

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/**
 * - `installed`: already running as the app (nothing to offer).
 * - `prompt`: the browser's own install window can open.
 * - `ios`: iPhone or iPad: Share → Add to Home Screen.
 * - `manual`: another browser: its menu → Install app.
 */
export type InstallState = "installed" | "prompt" | "ios" | "manual";

let deferred: InstallPrompt | null = null;
let installedNow = false;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Running from the home screen (Android, computers, iPhone). */
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhones and iPads (iPadOS says it's a Mac, but has touch). */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Starts listening for the browser's install prompt and for the app being installed (once). */
export const startInstallListening = () => {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPrompt;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installedNow = true;
    deferred = null;
    emit();
  });
  window.matchMedia("(display-mode: standalone)").addEventListener("change", emit);
};

export const getInstallState = (): InstallState => {
  if (installedNow || standalone()) return "installed";
  if (deferred) return "prompt";
  return isIos() ? "ios" : "manual";
};

/** Whether the page is the installed app (notifications on iPhone need it). */
export const isInstalledApp = () => typeof window !== "undefined" && standalone();

export const subscribeInstall = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Opens the browser's own install window; true when the visitor installed. */
export const promptInstall = async (): Promise<boolean> => {
  const prompt = deferred;
  if (!prompt) return false;
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  deferred = null;
  emit();
  return outcome === "accepted";
};
