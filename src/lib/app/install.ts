/**
 * Installing the site as an app (docs/app/SKILL.md). Chrome and Edge offer
 * their own install prompt (`beforeinstallprompt`), which is kept here so a
 * "Get the app" button can open it later; iPhones and other browsers only
 * install from their own menus, so the button shows that browser's steps.
 * Where the site can't be installed, or is installed already, nothing is
 * offered. `startInstallListening()` runs once, as early as the page's script
 * loads.
 */

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/**
 * - `installed`: running as the app, or the app is on this device already (nothing to offer).
 * - `unavailable`: this browser can't install the site (see `supportFor`), so there's nothing to offer either.
 * - `prompt`: the browser's own install window can open.
 * - `steps`: the browser installs only from its own menu; the button shows the steps (`installHelp`).
 */
export type InstallState = "installed" | "unavailable" | "prompt" | "steps";

/**
 * Which steps to show, by browser:
 * - `iosSafari` / `iosOther`: iPhone or iPad, in Safari / in Chrome, Edge, Firefox, Opera (Share → Add to Home Screen; Apple allows no install window).
 * - `android`: Chrome, Edge, Opera, Brave on Android before the browser offers its window (menu → Install app).
 * - `samsung`: Samsung Internet (menu → Add page to → Home screen).
 * - `firefoxAndroid`: Firefox on Android (menu → Add app to Home screen).
 * - `macSafari`: Safari 17 or newer on a Mac (File → Add to Dock).
 * - `chrome` / `edge`: Chrome (and Brave, Vivaldi, Chromium) / Edge on a computer before the window is offered; the last step depends on the system (`DeviceOs`).
 */
export type InstallGuide = "iosSafari" | "iosOther" | "android" | "samsung" | "firefoxAndroid" | "macSafari" | "chrome" | "edge";

/** The device's system, for the steps' last line on a computer (where the app ends up). */
export type DeviceOs = "ios" | "android" | "windows" | "mac" | "linux" | "chromeos";

/** The guides for computers (the sheet then says "window", not "home screen"). */
export const COMPUTER_GUIDES: readonly InstallGuide[] = ["macSafari", "chrome", "edge"];

export type InstallHelp = { guide: InstallGuide; os: DeviceOs };

/**
 * What a browser can do:
 * - `steps`: it can install the site; these are its steps (shown until it offers its own window, if it has one).
 * - `ifOffered`: it may be able to (another Chromium browser: Opera or Yandex on a computer, Mi, UC, Vivo browsers on Android): offered only once it fires its install window.
 * - `none`: it can't (inside another app's browser, Firefox on a computer, Safari before 17 on a Mac, iPhone browsers other than Safari before iOS 16.4).
 */
export type InstallSupport = { kind: "steps"; help: InstallHelp } | { kind: "ifOffered" } | { kind: "none" };

/** Apps' built-in browsers (Instagram, Facebook, Snapchat, LinkedIn, X, WeChat, TikTok, Pinterest, LINE, the Google app on iPhone) and Android's in-app web views (`; wv)`). */
const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Line\/|Snapchat|LinkedInApp|Twitter|MicroMessenger|musical_ly|BytedanceWebview|TikTok|Pinterest|GSA\/|; wv\)/;

/** "OS 16_3" → 16.03, so 16.4 compares as 16.04 (an iPad that says it's a Mac gives none). */
const iosVersion = (userAgent: string): number | null => {
  const match = /OS (\d+)_(\d+)/.exec(userAgent);
  return match ? Number(match[1]) + Number(match[2]) / 100 : null;
};

/** Safari's own version ("Version/17.4" → 17). */
const safariVersion = (userAgent: string): number | null => {
  const match = /Version\/(\d+)/.exec(userAgent);
  return match ? Number(match[1]) : null;
};

/** Plain Chrome: nothing between "Chrome/…" and the closing "Safari/…" but "Mobile" (other Chromium browsers add their own name; Brave, Vivaldi and Chromium don't, and install like Chrome). */
const PLAIN_CHROME = /Chrome\/[\d.]+ (?:Mobile )?Safari\/[\d.]+$/;

/** The system, from the user agent. `touchMac`: a Mac with a touch screen, which is an iPad (iPadOS says it's a Mac). */
export const osFor = (userAgent: string, touchMac = false): DeviceOs | null => {
  if (/iPhone|iPad|iPod/.test(userAgent) || touchMac) return "ios";
  if (/Android/.test(userAgent)) return "android";
  if (/CrOS/.test(userAgent)) return "chromeos";
  if (/Windows/.test(userAgent)) return "windows";
  if (/Macintosh|Mac OS X/.test(userAgent)) return "mac";
  if (/Linux|X11/.test(userAgent)) return "linux";
  return null;
};

/** What this browser can do about installing the site, from its user agent (see `InstallSupport`). */
export const supportFor = (userAgent: string, touchMac = false): InstallSupport => {
  const os = osFor(userAgent, touchMac);
  const steps = (guide: InstallGuide): InstallSupport => (os ? { kind: "steps", help: { guide, os } } : { kind: "none" });
  if (IN_APP.test(userAgent) || os === null) return { kind: "none" };

  if (os === "ios") {
    // Chrome, Firefox, Edge, Opera on iPhone gained Add to Home Screen in iOS 16.4; Safari always had it.
    if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(userAgent)) {
      const version = iosVersion(userAgent);
      return version !== null && version < 16.04 ? { kind: "none" } : steps("iosOther");
    }
    // Safari says "Version/… Safari/…"; an app's own web view says neither.
    return /Version\/[\d.]+.*Safari\//.test(userAgent) && !/Ddg\/|DuckDuckGo|YaBrowser/.test(userAgent) ? steps("iosSafari") : { kind: "none" };
  }

  if (os === "android") {
    if (/SamsungBrowser/.test(userAgent)) return steps("samsung");
    if (/Firefox/.test(userAgent)) return steps("firefoxAndroid");
    if (/EdgA\/|OPR\//.test(userAgent) || PLAIN_CHROME.test(userAgent)) return steps("android");
    return { kind: "ifOffered" };
  }

  // Computers: Windows, Mac, Linux (Ubuntu…), Chromebooks.
  if (/Firefox/.test(userAgent)) return { kind: "none" };
  if (/Edg\//.test(userAgent)) return steps("edge");
  if (PLAIN_CHROME.test(userAgent)) return steps("chrome");
  if (os === "mac" && /Safari\//.test(userAgent) && !/Chrome|Chromium/.test(userAgent)) {
    // Add to Dock arrived with Safari 17 (macOS Sonoma).
    return (safariVersion(userAgent) ?? 0) >= 17 ? steps("macSafari") : { kind: "none" };
  }
  return { kind: "ifOffered" };
};

/**
 * The state from what's known. `installedBefore`: this device has the app,
 * by the browser's own word (`getInstalledRelatedApps`) or because it was
 * installed from this browser earlier.
 */
export const stateFrom = ({ standalone, installedNow, offered, installedBefore, support }: { standalone: boolean; installedNow: boolean; offered: boolean; installedBefore: boolean; support: InstallSupport }): InstallState => {
  if (standalone || installedNow) return "installed";
  // The browser offering its window means the app isn't installed, whatever was remembered.
  if (offered) return "prompt";
  if (installedBefore) return "installed";
  return support.kind === "steps" ? "steps" : "unavailable";
};

let deferred: InstallPrompt | null = null;
let installedNow = false;
let installedBefore = false;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Remembers on this device that the app was installed from this browser (the browser can't always tell later). */
const REMEMBER_KEY = "vidhilikhit:app-installed";
const remember = (installed: boolean) => {
  installedBefore = installed;
  try {
    if (installed) localStorage.setItem(REMEMBER_KEY, "1");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Storage blocked: the browser's own signals still apply.
  }
};

/** Running from the home screen, the Dock or its own window (Android, iPhone, computers). */
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const touchMac = () => navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;

/** This browser's steps, or `null` where it can't install the site. */
export const installHelp = (): InstallHelp | null => {
  const support = supportFor(navigator.userAgent, touchMac());
  return support.kind === "steps" ? support.help : null;
};

/**
 * Asks the browser whether the app is on this device (Chrome and Edge on
 * Android and computers; the manifest lists itself in `related_applications`).
 * Only a yes counts: a browser that can't tell says no.
 */
const askBrowser = async () => {
  const ask = (navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }).getInstalledRelatedApps;
  if (!ask) return;
  try {
    const apps = await ask.call(navigator);
    if (apps.length > 0 && !deferred) {
      remember(true);
      emit();
    }
  } catch {
    // Not allowed here (e.g. inside a frame): nothing learned.
  }
};

/** Starts listening for the browser's install prompt and for the app being installed (once). */
export const startInstallListening = () => {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    installedBefore = localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    installedBefore = false;
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPrompt;
    // Offered again: the app was removed since.
    if (installedBefore) remember(false);
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installedNow = true;
    deferred = null;
    remember(true);
    emit();
  });
  window.matchMedia("(display-mode: standalone)").addEventListener("change", emit);
  void askBrowser();
};

export const getInstallState = (): InstallState =>
  stateFrom({
    standalone: standalone(),
    installedNow,
    offered: deferred !== null,
    installedBefore,
    support: supportFor(navigator.userAgent, touchMac()),
  });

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
