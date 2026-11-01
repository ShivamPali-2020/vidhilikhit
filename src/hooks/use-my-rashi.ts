"use client";

import { useSyncExternalStore } from "react";
import { foundRashiSnapshot, parseRashi, subscribeFoundRashi } from "@/lib/account/my-rashi";
import { useMe } from "./use-me";

/** The visitor's own rashi and where it came from. */
export type MyRashi = { rashi: number; from: "found" | "profile" } | { rashi: null; from: null };

/**
 * The visitor's own rashi (Moon sign): the one found with "Find my rashi" on
 * this device, else a signed-in person's from their profile's birth details.
 * Unknown (null) during the server render and hydration.
 */
export function useMyRashi(): MyRashi {
  const me = useMe();
  const found = parseRashi(useSyncExternalStore(subscribeFoundRashi, foundRashiSnapshot, () => ""));
  if (found !== null) return { rashi: found, from: "found" };
  if (me?.moonSign != null) return { rashi: me.moonSign, from: "profile" };
  return { rashi: null, from: null };
}
