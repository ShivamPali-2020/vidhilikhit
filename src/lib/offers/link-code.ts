import { normalizeCode } from "@/lib/offers/pricing";

/**
 * An offer code that came with a link (`?code=DIWALI`, docs/offers/SKILL.md),
 * kept in this tab for the visit so it waits at the pay step (online
 * booking) and goes into a booking button's WhatsApp message (booking on
 * WhatsApp). Small on purpose: the website's tracking reads it on every page.
 */

const CODE_KEY = "vl-offer-code";

/**
 * A link's `?code=` when it can be an offer code. Signing in with Google
 * comes back with `?code=<uuid>` too (Supabase's PKCE), which never fits
 * an offer code's 3 to 20 characters, so it's left alone.
 */
export const linkedCode = (): string | null => normalizeCode(new URLSearchParams(window.location.search).get("code") ?? "");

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

/** Keeps the code the page's link brought, if any, for the rest of the visit. */
export const keepLinkedCode = () => {
  try {
    const linked = linkedCode();
    if (linked) saveCode(linked);
  } catch {
    // No window or storage: nothing to keep.
  }
};
