"use client";

import { useSyncExternalStore } from "react";
import { noOffers, offersSnapshot, saleOf, subscribeOffers } from "@/lib/offers/live";
import type { PublicOffer } from "@/types";

/**
 * The sales running now (`src/lib/offers/live.ts`). None during the server
 * render and hydration, so a sale appears just after the page loads and the
 * built page stays the same for everyone.
 */
export function useLiveOffers(): readonly PublicOffer[] {
  return useSyncExternalStore(subscribeOffers, offersSnapshot, noOffers);
}

/** A consultation's running sale and its price with it, or null. */
export function useSale(slug: string) {
  return saleOf(useLiveOffers(), slug);
}
