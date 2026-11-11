"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/hooks/use-session";
import { loadProfile } from "@/lib/account/account-data";
import { clearEmailLink, readEmailLink, safeNext, verifyEmailLink } from "@/lib/account/auth";
import { rememberProfile } from "@/lib/account/me";
import { askForWelcome } from "@/lib/account/welcome";
import type { BookingContent } from "@/components/section/booking/booking.schema";
import type { AccountContent, Locale, PlanBookableService, UiDictionary } from "@/types";

export type BookingLabels = { time: BookingContent["time"]; details: BookingContent["details"] };
import { AccountHome } from "./AccountHome";
import { SignInCard } from "./SignInCard";

/** What the account page hands the view (all from the build). */
export type AccountViewProps = {
  /** Id for the page's `<h1>` (the section is labelled by it). */
  titleId: string;
  content: AccountContent;
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  /** Consultation names by slug. */
  serviceNames: Record<string, string>;
  /** Consultations a plan credit can book (for the "Your plans" section). */
  bookableServices: PlanBookableService[];
  /** The booking page's time and details labels, for the plan booking flow. */
  bookingLabels: BookingLabels;
  languages: { value: Locale; label: string }[];
  /** Rashi names in this language, Mesh first (the "For you" card). */
  rashiNames: string[];
  /** "Get the app" and the notifications switch. */
  appLabels: UiDictionary["app"];
};

/** Address parameters Supabase adds on the way back from Google. */
const AUTH_PARAMS = ["code", "error", "error_code", "error_description"];

/**
 * What the way back from Google left in the address (read before supabase-js
 * uses it): whether it came back at all, and the reason Supabase gave when it
 * failed. A `?code=` that's still there once the session is known didn't work.
 */
const readGoogleReturn = (): { returned: boolean; reason: string | null } => {
  // Google's way back (PKCE) puts everything in the query; the hash belongs to the email's button.
  const query = new URLSearchParams(window.location.search);
  const reason = (query.get("error_description") ?? query.get("error"))?.trim().slice(0, 200) || null;
  return { returned: query.has("code") || reason !== null, reason };
};

/** Takes Google's parameters out of the address (the hash too, where an error can come back). */
const clearAuthParams = () => {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  if (!AUTH_PARAMS.some((key) => url.searchParams.has(key) || hash.has(key))) return;
  for (const key of AUTH_PARAMS) url.searchParams.delete(key);
  window.history.replaceState(null, "", `${url.pathname}${url.search}${hash.has("error") ? "" : url.hash}`);
};

/** A quiet "checking…" state while supabase-js reads the session. */
export function AccountLoading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-24 text-muted">
      <Loader2 className="size-5 animate-spin text-accent-ink" aria-hidden />
      {label}
    </p>
  );
}

/**
 * The account page: the sign-in card when signed out, the account when signed
 * in. It also:
 * - signs in from the email's button (`#token_hash=…`) without typing the code;
 * - after signing in, asks for the welcome email (sent once per account) and
 *   goes on to `?next=` (a page of ours, e.g. the Kundli the visitor wanted to
 *   save), remembering who they are for the personal touches on the way;
 * - tidies Google's parameters out of the address.
 * The server renders the "checking" state; the session is only known in the browser.
 */
export function AccountView(props: AccountViewProps) {
  const session = useSession();
  const router = useRouter();
  const [emailLink] = useState(() => (typeof window === "undefined" ? null : readEmailLink()));
  const [googleReturn] = useState(() => (typeof window === "undefined" ? null : readGoogleReturn()));
  const [link, setLink] = useState<"checking" | "failed" | null>(emailLink ? "checking" : null);
  const linkStarted = useRef(false);
  const next = session.status === "signed-in" ? safeNext(new URLSearchParams(window.location.search).get("next")) : null;

  useEffect(() => {
    if (!emailLink || linkStarted.current) return;
    linkStarted.current = true;
    clearEmailLink();
    // On success the session listener takes over; only a failure needs showing.
    void verifyEmailLink(emailLink).then((problem) => {
      if (problem) setLink("failed");
    });
  }, [emailLink]);

  useEffect(() => {
    if (session.status === "loading") return;
    if (session.status === "signed-out") {
      // A failed return from Google: its message is shown once; a reload starts clean.
      if (googleReturn?.returned) clearAuthParams();
      return;
    }
    const { user, access_token: token } = session.session;
    void askForWelcome(user.id, token);
    if (next) {
      // The account page is skipped, so remember the person here (finishes in the background).
      void loadProfile(user.id).then(rememberProfile, () => undefined);
      router.replace(next);
      return;
    }
    clearAuthParams();
  }, [session, next, router, googleReturn]);

  if (session.status === "loading" || next) return <AccountLoading label={props.content.account.loading} />;
  if (session.status === "signed-out" && link === "checking") return <AccountLoading label={props.content.signIn.verifying} />;
  if (session.status === "signed-out") {
    return (
      <SignInCard
        titleId={props.titleId}
        content={props.content.signIn}
        locale={props.locale}
        initialProblem={link === "failed" ? "linkExpired" : googleReturn?.returned ? "googleFailed" : null}
        reason={googleReturn?.reason ?? null}
      />
    );
  }
  return <AccountHome {...props} session={session.session} />;
}
