import { describe, expect, it } from "vitest";
import dashboard from "@/content/dashboard.json";
import en from "@/content/en/ui.json";
import hi from "@/content/hi/ui.json";
import mr from "@/content/mr/ui.json";
import { COMPUTER_GUIDES, osFor, stateFrom, supportFor, type InstallGuide, type InstallSupport } from "./install";

/** Real user agents for each phone, tablet, computer and browser. */
const UA = {
  // iPhone and iPad
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  iphoneSafariOld: "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1",
  ipadSafari: "Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1",
  ipadAsMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.119 Mobile/15E148 Safari/604.1",
  iphoneChromeIos163: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/112.0.5615.46 Mobile/15E148 Safari/604.1",
  iphoneChromeIos164: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/112.0.5615.46 Mobile/15E148 Safari/604.1",
  iphoneFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/141.0 Mobile/15E148 Safari/605.1.15",
  iphoneEdge: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/138.0.3351.83 Mobile/15E148 Safari/605.1.15",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 389.0.0.49.87 (iPhone15,3; iOS 18_5; en_IN; en; scale=3.00; 1290x2796; 754813586)",
  iphoneFacebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBBV/752442110;FBDV/iPhone15,3;FBMD/iPhone;FBSN/iOS;FBSV/18.5;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/80]",
  iphoneGoogleApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/380.0.783512428 Mobile/15E148 Safari/604.1",
  iphoneAppWebView: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  iphoneDuckDuckGo: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15",
  // Android phones and tablets
  androidChrome: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  androidChromeTablet: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  androidEdge: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36 EdgA/138.0.0.0",
  androidOpera: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36 OPR/90.0.0.0",
  androidSamsung: "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:141.0) Gecko/141.0 Firefox/141.0",
  androidMiBrowser: "Mozilla/5.0 (Linux; U; Android 13; en-in; 2201117TI Build/TKQ1.221114.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0.5615.136 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.5.0-gn",
  androidUc: "Mozilla/5.0 (Linux; U; Android 10; en-US; RMX1911 Build/QKQ1.200209.002) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/78.0.3904.108 UCBrowser/13.4.0.1306 Mobile Safari/537.36",
  androidInstagram: "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.7204.63 Mobile Safari/537.36 Instagram 389.0.0.42.71 Android",
  androidFacebook: "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.7204.63 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.38.101;]",
  androidWebView: "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.7204.63 Mobile Safari/537.36",
  // Windows
  windowsChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0",
  windowsFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:141.0) Gecko/20100101 Firefox/141.0",
  windowsOpera: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36 OPR/121.0.0.0",
  // Mac (MacBook, iMac)
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  macEdge: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0",
  macSafari18: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  macSafari17: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  macSafari16: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:141.0) Gecko/20100101 Firefox/141.0",
  // Linux (Ubuntu…) and Chromebooks
  ubuntuChrome: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  ubuntuEdge: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0",
  ubuntuFirefox: "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:141.0) Gecko/20100101 Firefox/141.0",
  chromebook: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  // Neither a phone nor a computer browser
  bot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
};

const steps = (guide: InstallGuide, os: string): InstallSupport => ({ kind: "steps", help: { guide, os } as never });
const NONE: InstallSupport = { kind: "none" };
const IF_OFFERED: InstallSupport = { kind: "ifOffered" };

describe("supportFor: whether this browser can install the site, and its steps", () => {
  it.each([
    ["iPhone Safari", UA.iphoneSafari, steps("iosSafari", "ios")],
    ["iPhone Safari on iOS 15 (Safari always could)", UA.iphoneSafariOld, steps("iosSafari", "ios")],
    ["iPad Safari", UA.ipadSafari, steps("iosSafari", "ios")],
    ["iPhone Chrome", UA.iphoneChrome, steps("iosOther", "ios")],
    ["iPhone Chrome on iOS 16.4", UA.iphoneChromeIos164, steps("iosOther", "ios")],
    ["iPhone Firefox", UA.iphoneFirefox, steps("iosOther", "ios")],
    ["iPhone Edge", UA.iphoneEdge, steps("iosOther", "ios")],
    ["Android Chrome", UA.androidChrome, steps("android", "android")],
    ["Android tablet Chrome", UA.androidChromeTablet, steps("android", "android")],
    ["Android Edge", UA.androidEdge, steps("android", "android")],
    ["Android Opera", UA.androidOpera, steps("android", "android")],
    ["Samsung Internet", UA.androidSamsung, steps("samsung", "android")],
    ["Android Firefox", UA.androidFirefox, steps("firefoxAndroid", "android")],
    ["Windows Chrome", UA.windowsChrome, steps("chrome", "windows")],
    ["Windows Edge", UA.windowsEdge, steps("edge", "windows")],
    ["Mac Chrome", UA.macChrome, steps("chrome", "mac")],
    ["Mac Edge", UA.macEdge, steps("edge", "mac")],
    ["Mac Safari 18", UA.macSafari18, steps("macSafari", "mac")],
    ["Mac Safari 17", UA.macSafari17, steps("macSafari", "mac")],
    ["Ubuntu Chrome", UA.ubuntuChrome, steps("chrome", "linux")],
    ["Ubuntu Edge", UA.ubuntuEdge, steps("edge", "linux")],
    ["Chromebook", UA.chromebook, steps("chrome", "chromeos")],
  ])("installs: %s", (_, userAgent, expected) => {
    expect(supportFor(userAgent)).toEqual(expected);
  });

  it("an iPad that says it's a Mac (touch screen) gets the iPhone steps; a Mac without touch gets the Dock", () => {
    expect(supportFor(UA.ipadAsMac, true)).toEqual(steps("iosSafari", "ios"));
    expect(supportFor(UA.ipadAsMac, false)).toEqual(steps("macSafari", "mac"));
  });

  it.each([
    ["iPhone Chrome before iOS 16.4", UA.iphoneChromeIos163],
    ["Instagram on iPhone", UA.iphoneInstagram],
    ["Facebook on iPhone", UA.iphoneFacebook],
    ["the Google app on iPhone", UA.iphoneGoogleApp],
    ["an app's web view on iPhone", UA.iphoneAppWebView],
    ["DuckDuckGo on iPhone", UA.iphoneDuckDuckGo],
    ["Instagram on Android", UA.androidInstagram],
    ["Facebook on Android", UA.androidFacebook],
    ["an app's web view on Android", UA.androidWebView],
    ["Firefox on Windows", UA.windowsFirefox],
    ["Firefox on a Mac", UA.macFirefox],
    ["Firefox on Ubuntu", UA.ubuntuFirefox],
    ["Safari 16 on a Mac (no Add to Dock)", UA.macSafari16],
    ["a search engine's crawler", UA.bot],
  ])("can't install, so nothing is offered: %s", (_, userAgent) => {
    expect(supportFor(userAgent)).toEqual(NONE);
  });

  it.each([
    ["Opera on Windows", UA.windowsOpera],
    ["Mi Browser on Android", UA.androidMiBrowser],
    ["UC Browser on Android", UA.androidUc],
  ])("offered only if the browser opens its own install window: %s", (_, userAgent) => {
    expect(supportFor(userAgent)).toEqual(IF_OFFERED);
  });
});

describe("osFor", () => {
  it("tells phones, tablets and each computer system apart", () => {
    expect(osFor(UA.iphoneSafari)).toBe("ios");
    expect(osFor(UA.ipadAsMac, true)).toBe("ios");
    expect(osFor(UA.androidChrome)).toBe("android");
    expect(osFor(UA.windowsEdge)).toBe("windows");
    expect(osFor(UA.macSafari18)).toBe("mac");
    expect(osFor(UA.ubuntuFirefox)).toBe("linux");
    expect(osFor(UA.chromebook)).toBe("chromeos");
    expect(osFor(UA.bot)).toBeNull();
  });
});

describe("stateFrom: what the button and the hero's strip do", () => {
  const base = { standalone: false, installedNow: false, offered: false, installedBefore: false, support: steps("chrome", "windows") };

  it("shows the steps where the browser can install", () => {
    expect(stateFrom(base)).toBe("steps");
  });

  it("opens the browser's own window once it's offered, even for a browser that only installs that way", () => {
    expect(stateFrom({ ...base, offered: true })).toBe("prompt");
    expect(stateFrom({ ...base, offered: true, support: IF_OFFERED })).toBe("prompt");
  });

  it("offers nothing where the browser can't install, or hasn't offered its window", () => {
    expect(stateFrom({ ...base, support: NONE })).toBe("unavailable");
    expect(stateFrom({ ...base, support: IF_OFFERED })).toBe("unavailable");
  });

  it("offers nothing inside the app, right after installing, or when the app is on the device already", () => {
    expect(stateFrom({ ...base, standalone: true })).toBe("installed");
    expect(stateFrom({ ...base, standalone: true, offered: true })).toBe("installed");
    expect(stateFrom({ ...base, installedNow: true })).toBe("installed");
    expect(stateFrom({ ...base, installedBefore: true })).toBe("installed");
  });

  it("an offered window wins over a remembered install (the app was removed since)", () => {
    expect(stateFrom({ ...base, installedBefore: true, offered: true })).toBe("prompt");
  });
});

describe("the steps' words", () => {
  const guides: InstallGuide[] = ["iosSafari", "iosOther", "android", "samsung", "firefoxAndroid", "macSafari", "chrome", "edge"];
  const sets = { en: en.app, hi: hi.app, mr: mr.app, dashboard: dashboard.app };

  it.each(Object.entries(sets))("%s has steps for every browser, an ending for every computer system and the computer line", (_, labels) => {
    for (const guide of guides) expect(labels.guides[guide].length, guide).toBeGreaterThan(0);
    for (const os of ["windows", "mac", "linux", "chromeos"] as const) expect(labels.endings[os]).toBeTruthy();
    expect(labels.textComputer).toBeTruthy();
  });

  it("the computer guides are the ones that say \"window\"", () => {
    expect([...COMPUTER_GUIDES].sort()).toEqual(["chrome", "edge", "macSafari"]);
  });
});
