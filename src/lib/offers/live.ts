import { api } from "@/lib/api/client";
import { normalizeCode } from "@/lib/offers/pricing";
import type { PublicOffer } from "@/types";

/**
 * The sales running now (docs/offers/SKILL.md), read once per visit from the
 * backend (`GET /api/offers`) and shared by every price on the page. The
 * site is built ahead of time, so a sale that starts or ends between builds
 * still shows right. Kept a minute in this tab (moving between pages doesn't
 * ask again or flash); when it can't be read, prices simply show as built.
 */

const KEY = "vl-offers";
/** A code that came with a link (`?code=DIWALI`), kept for this visit so it waits at the pay step. */
const CODE_KEY = "vl-offer-code";
const KEEP_MS = 60_000;
const NONE: readonly PublicOffer[] = [];

let offers: readonly PublicOffer[] = NONE;
let started = false;
const listeners = new Set<() => void>();

const publish = (next: readonly PublicOffer[]) => {
  offers = next;
  for (const listener of listeners) listener();
};

const remembered = (): readonly PublicOffer[] | null => {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as { at?: unknown; offers?: unknown } | null;
    if (saved && typeof saved.at === "number" && Date.now() - saved.at < KEEP_MS && Array.isArray(saved.offers)) return saved.offers as PublicOffer[];
  } catch {
    // Storage blocked or odd: ask the backend.
  }
  return null;
};

const remember = (next: readonly PublicOffer[]) => {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), offers: next }));
  } catch {
    // Storage blocked: nothing to keep.
  }
};

/**
 * A link's `?code=` when it can be an offer code. Signing in with Google
 * comes back with `?code=<uuid>` too (Supabase's PKCE), which never fits
 * an offer code's 3 to 20 characters, so it's left alone.
 */
const linkedCode = (): string | null => normalizeCode(new URLSearchParams(window.location.search).get("code") ?? "");

/** The code a link brought (any page; the booking page fills it in), or the one applied last. */
export const savedCode = (): string | null => {
  try {
    return linkedCode() ?? normalizeCode(window.sessionStorage.getItem(CODE_KEY) ?? "");
  } catch {
    return null;
  }
};

/** Keeps the applied code for this visit (null forgets it). */
export const saveCode = (code: string | null) => {
  try {
    if (code) window.sessionStorage.setItem(CODE_KEY, code);
    else window.sessionStorage.removeItem(CODE_KEY);
  } catch {
    // Storage blocked: the code is kept on this page only.
  }
};

/** Reads the offers once (the first price or banner on the page asks), and keeps a code a link brought. */
const start = () => {
  if (started || typeof window === "undefined") return;
  started = true;
  const linked = linkedCode();
  if (linked) saveCode(linked);
  const kept = remembered();
  if (kept) {
    publish(kept);
    return;
  }
  api.liveOffers().then(
    (response) => {
      const live = response.offers.filter((offer) => !offer.endsAt || Date.parse(offer.endsAt) > Date.now());
      remember(live);
      publish(live);
    },
    () => undefined,
  );
};

export const subscribeOffers = (listener: () => void) => {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const offersSnapshot = () => offers;
export const noOffers = () => NONE;

/** A consultation's sale: the running sale that takes most off it, and its price with it (paise). */
export const saleOf = (all: readonly PublicOffer[], slug: string): { offer: PublicOffer; pricePaise: number } | null => {
  let best: { offer: PublicOffer; pricePaise: number } | null = null;
  for (const offer of all) {
    const price = offer.kind === "sale" ? offer.prices[slug] : undefined;
    if (price !== undefined && (best === null || price < best.pricePaise)) best = { offer, pricePaise: price };
  }
  return best;
};

/** The offer the top banner shows (an owner's choice; the newest first). */
export const bannerOf = (all: readonly PublicOffer[]): PublicOffer | null => all.find((offer) => offer.banner) ?? null;
