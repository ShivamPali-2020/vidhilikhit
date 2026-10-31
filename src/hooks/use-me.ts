"use client";

import { useMemo, useSyncExternalStore } from "react";
import { meSnapshot, parseMe, subscribeMe } from "@/lib/account/me";
import type { Me } from "@/types";

/**
 * The signed-in person as this device knows them (`src/lib/account/me.ts`),
 * or null: signed out, or not known yet. Null during the server render and
 * hydration, so personal touches appear just after the page loads.
 */
export function useMe(): Me | null {
  const raw = useSyncExternalStore(subscribeMe, meSnapshot, () => "");
  return useMemo(() => parseMe(raw), [raw]);
}
