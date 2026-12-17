import type { ClientHandover } from "@/types";

/** Where the clients wait in the tab's sessionStorage (a list can be too long for a link). */
export const HANDOVER_KEY = "vl-offer-clients";
/** A handover older than this is ignored (the owner went elsewhere first). */
export const HANDOVER_MAX_AGE_MS = 10 * 60_000;
/** The most emails an offer's chosen clients can hold (the database's own limit). */
export const HANDOVER_MAX = 5_000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Leaves the clients for New offer to pick up (`/dashboard/offer/?new=1&clients=1`). */
export const handOverClients = (store: Store, emails: readonly string[], list: string, now: number) => {
  const unique = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))].slice(0, HANDOVER_MAX);
  store.setItem(HANDOVER_KEY, JSON.stringify({ emails: unique, list, at: now } satisfies ClientHandover));
};

/** Takes the handed-over clients once (they're removed), or null when there are none, they're stale or unreadable. */
export const takeClientHandover = (store: Store, now: number): ClientHandover | null => {
  const raw = store.getItem(HANDOVER_KEY);
  if (raw === null) return null;
  store.removeItem(HANDOVER_KEY);
  try {
    const value = JSON.parse(raw) as Partial<ClientHandover>;
    if (!Array.isArray(value.emails) || typeof value.list !== "string" || typeof value.at !== "number") return null;
    if (now - value.at > HANDOVER_MAX_AGE_MS || value.at > now + 60_000) return null;
    const emails = value.emails.filter((email): email is string => typeof email === "string" && email.includes("@")).slice(0, HANDOVER_MAX);
    return emails.length ? { emails, list: value.list, at: value.at } : null;
  } catch {
    return null;
  }
};
