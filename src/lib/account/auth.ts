import { localizedHref } from "@/lib/i18n/paths";
import { getSupabase } from "@/lib/supabase/client";
import { forgetMe } from "./me";
import type { Locale } from "@/types";

/**
 * Signing in and out, on top of Supabase Auth: a one-time code by email, or
 * Google. Each action returns `null` when it worked, otherwise a `SignInProblem`
 * that the page turns into a sentence in the visitor's language.
 */

/** What can go wrong, as keys of the sign-in labels (`account.json` → `signIn.problems`). */
export type SignInProblem =
  | "invalidEmail"
  | "rateLimited"
  | "badCode"
  | "linkExpired"
  | "network"
  | "unavailable"
  | "googleFailed"
  | "generic";

/** A loose but useful email check; Supabase does the real one. */
export const looksLikeEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

/** Sorts a Supabase or network error into one of the problems above. */
export const problemOf = (error: unknown): SignInProblem => {
  if (error instanceof TypeError) return "network";
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  if (status === 429 || code?.startsWith("over_")) return "rateLimited";
  if (code === "otp_expired" || code === "otp_disabled" || code === "invalid_credentials") return "badCode";
  if (code === "email_address_invalid" || code === "validation_failed") return "invalidEmail";
  if (code === "provider_disabled" || code === "email_provider_disabled" || code === "signup_disabled") return "unavailable";
  if (status === 0) return "network";
  return "generic";
};

const attempt = async (action: () => Promise<{ error: unknown }>): Promise<SignInProblem | null> => {
  try {
    const { error } = await action();
    return error ? problemOf(error) : null;
  } catch (error) {
    return problemOf(error);
  }
};

/** The account page in `locale`, keeping `next`: where Google and the email's sign-in button return to. */
const accountPageUrl = (locale: Locale, next: string | null): string => {
  const url = new URL(localizedHref(locale, "/account/"), window.location.origin);
  if (next) url.searchParams.set("next", next);
  return url.toString();
};

/**
 * Emails a one-time sign-in code. A first-time visitor's account is created
 * now (it counts as verified once the code is used); their language is kept
 * for their profile. The email also has a "Sign in" button back to this page
 * (`emailRedirectTo`), which signs in without typing the code.
 */
export const sendEmailCode = (email: string, locale: Locale, next: string | null = null) =>
  attempt(async () =>
    (await getSupabase()).auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, data: { locale }, emailRedirectTo: accountPageUrl(locale, next) },
    }),
  );

/** Checks the code from the email; on success the visitor is signed in. */
export const verifyEmailCode = (email: string, code: string) =>
  attempt(async () =>
    (await getSupabase()).auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" }),
  );

/**
 * The sign-in button in the email opens the account page with
 * `#token_hash=…` (the code in another form). Returns it, or null.
 * In the hash, so it never reaches a server log or a link scanner.
 */
export const readEmailLink = (): string | null => {
  const tokenHash = new URLSearchParams(window.location.hash.slice(1)).get("token_hash");
  return tokenHash && /^[\w-]{8,200}$/.test(tokenHash) ? tokenHash : null;
};

/** Takes the sign-in link's token out of the address once it has been read. */
export const clearEmailLink = (): void => {
  const url = new URL(window.location.href);
  url.hash = "";
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
};

/** Signs in with the email's button (works on any device, like the code). */
export const verifyEmailLink = (tokenHash: string) =>
  attempt(async () => (await getSupabase()).auth.verifyOtp({ token_hash: tokenHash, type: "email" })).then((problem) =>
    problem === "badCode" ? "linkExpired" : problem,
  );

/**
 * Sends the visitor to Google, then back to the account page (with `next`
 * kept, so they still land where they were going).
 */
export const continueWithGoogle = (locale: Locale, next: string | null) =>
  attempt(async () =>
    (await getSupabase()).auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: accountPageUrl(locale, next), queryParams: { prompt: "select_account" } },
    }),
  );

/** Signs out on this device (and forgets the personal touches). */
export const signOut = async (): Promise<void> => {
  forgetMe();
  await (await getSupabase()).auth.signOut({ scope: "local" });
};

/**
 * Where to go after signing in: the `next` page if it is one of ours (a path
 * starting with a single "/"), otherwise nowhere — stay on the account page.
 * Never an outside address, so the link can't be used to send people elsewhere.
 */
export const safeNext = (value: string | null): string | null =>
  value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : null;
