"use client";

import type { Session } from "@supabase/supabase-js";
import { ExternalLink, Loader2, LogOut, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { buttonClasses, Button } from "@/components/common/Button";
import { Logo } from "@/components/common/logo/Logo";
import { i18nConfig } from "@/config/i18n.config";
import { useSession } from "@/hooks/use-session";
import { signOut } from "@/lib/account/auth";
import { firstNameOf } from "@/lib/account/me";
import { loadRole } from "@/lib/dashboard/dashboard-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountRole } from "@/types";
import type { DashboardContent } from "./dashboard.schema";

/** What every dashboard page gets from the shell once access is checked. */
type DashboardContextValue = {
  session: Session;
  /** The access token for the backend's admin routes (kept fresh by supabase-js). */
  token: string;
  firstName: string;
  content: DashboardContent;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

/** The signed-in admin and the dashboard's words (only inside `DashboardShell`). */
export const useDashboard = (): DashboardContextValue => {
  const value = use(DashboardContext);
  if (!value) throw new Error("useDashboard needs DashboardShell");
  return value;
};

type Access = { status: "loading" } | { status: "ready"; role: AccountRole } | { status: "error" };

const NAV = [
  { href: "/dashboard/", key: "home" },
  { href: "/dashboard/bookings/", key: "bookings" },
] as const;

/** The account page, where signing in happens (in the site's default language). */
const accountPath = `/${i18nConfig.defaultLocale}/account/`;

/** A centred card for the states before the dashboard itself. */
function GateCard({ children }: { children: ReactNode }) {
  return <div className="mx-auto mt-16 max-w-md rounded-[2rem] border border-border bg-surface p-7 text-center shadow-sm">{children}</div>;
}

/**
 * The dashboard's frame: the top bar and navigation, and the access check.
 * Signed out → a sign-in link that comes back here; signed in without owner
 * or admin access → a polite stop. The database decides what anyone can read
 * (row-level security), and the backend checks every action again, so this
 * check is only about showing the right screen.
 */
export function DashboardShell({ content, children }: { content: DashboardContent; children: ReactNode }) {
  const session = useSession();
  const pathname = usePathname();
  const [access, setAccess] = useState<Access>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const userId = session.status === "signed-in" ? session.session.user.id : null;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadRole().then(
      (role) => active && setAccess({ status: "ready", role }),
      () => active && setAccess({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  const allowed = session.status === "signed-in" && access.status === "ready" && access.role !== "client";
  const meta = session.status === "signed-in" ? (session.session.user.user_metadata as { full_name?: string; name?: string }) : {};

  const leave = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  };

  let body: ReactNode;
  if (session.status === "loading" || (session.status === "signed-in" && access.status === "loading")) {
    body = (
      <p role="status" className="flex items-center justify-center gap-2 py-24 text-muted">
        <Loader2 className="size-5 animate-spin text-accent-ink" aria-hidden />
        {content.gate.checking}
      </p>
    );
  } else if (session.status === "signed-out") {
    const next = typeof window === "undefined" ? "/dashboard/" : `${window.location.pathname}${window.location.search}`;
    body = (
      <GateCard>
        <Logo variant="mark" className="mx-auto size-14" />
        <h1 className="mt-4 font-display text-2xl font-semibold text-fg">{content.gate.signedOutTitle}</h1>
        <p className="mt-2 text-sm text-muted">{content.gate.signedOutText}</p>
        <a href={`${accountPath}?next=${encodeURIComponent(next)}`} className={cn(buttonClasses(), "mt-6 w-full")}>
          {content.gate.signIn}
        </a>
      </GateCard>
    );
  } else if (access.status === "error") {
    body = (
      <GateCard>
        <p role="alert" className="text-fg">
          {content.gate.error}
        </p>
        <Button variant="secondary" className="mt-5" onClick={() => setAttempt((count) => count + 1)}>
          {content.gate.retry}
        </Button>
      </GateCard>
    );
  } else if (!allowed) {
    body = (
      <GateCard>
        <ShieldAlert className="mx-auto size-10 text-accent-ink" aria-hidden />
        <h1 className="mt-4 font-display text-2xl font-semibold text-fg">{content.gate.notAllowedTitle}</h1>
        <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">
          {fillTemplate(content.gate.notAllowedText, { email: session.session.user.email ?? "" })}
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <a href={accountPath} className={buttonClasses()}>
            {content.gate.account}
          </a>
          <Button variant="secondary" disabled={signingOut} onClick={leave}>
            {content.nav.signOut}
          </Button>
        </div>
      </GateCard>
    );
  } else {
    body = (
      <DashboardContext
        value={{
          session: session.session,
          token: session.session.access_token,
          firstName: firstNameOf(meta.full_name ?? meta.name ?? ""),
          content,
        }}
      >
        {children}
      </DashboardContext>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/dashboard/" className="flex min-w-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <Logo variant="mark" className="size-9 shrink-0" />
            <span className="truncate font-display text-lg font-semibold text-fg">{content.brand}</span>
          </Link>
          <div className="flex items-center gap-1">
            <a
              href={`/${i18nConfig.defaultLocale}/`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ExternalLink className="size-4" aria-hidden />
              <span className="hidden sm:inline">{content.nav.site}</span>
            </a>
            {allowed ? (
              <button
                type="button"
                disabled={signingOut}
                onClick={leave}
                aria-label={content.nav.signOut}
                className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">{content.nav.signOut}</span>
              </button>
            ) : null}
          </div>
        </div>
        {allowed ? (
          <nav aria-label={content.nav.label} className="mx-auto flex max-w-6xl gap-1 px-4 pb-2">
            {NAV.map((item) => {
              const current = item.key === "home" ? pathname === "/dashboard" || pathname === "/dashboard/" : pathname.startsWith("/dashboard/booking");
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    current ? "bg-primary text-on-primary" : "text-muted hover:bg-subtle hover:text-fg",
                  )}
                >
                  {content.nav[item.key]}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 pb-16 pt-6">
        {body}
      </main>
    </div>
  );
}
