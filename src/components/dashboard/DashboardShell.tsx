"use client";

import type { Session } from "@supabase/supabase-js";
import { ExternalLink, Loader2, LockKeyhole, ShieldAlert } from "lucide-react";
import { domMax, LazyMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { buttonClasses, Button } from "@/components/common/Button";
import { Logo } from "@/components/common/logo/Logo";
import { i18nConfig } from "@/config/i18n.config";
import { useSession } from "@/hooks/use-session";
import { signOut } from "@/lib/account/auth";
import { firstNameOf, rememberStaff } from "@/lib/account/me";
import { countRequests, loadRole } from "@/lib/dashboard/dashboard-data";
import { loadLiveCount } from "@/lib/dashboard/insights-data";
import { LIVE_BADGE_MS } from "@/lib/insights/live";
import { INSIGHTS_ON } from "@/config/features.config";
import { countPendingReviews } from "@/lib/dashboard/reviews-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountRole } from "@/types";
import type { DashboardContent } from "./dashboard.schema";
import { DashboardSidebar, DashboardTabBar, type NavCounts } from "./DashboardNav";
import { PublishPill, PublishSheet } from "./publish/PublishControls";
import { PublishProvider } from "./publish/PublishProvider";
import { Toaster } from "./ui/Toaster";

/** What every dashboard page gets from the shell once access is checked. */
type DashboardContextValue = {
  session: Session;
  /** The access token for the backend's admin routes (kept fresh by supabase-js). */
  token: string;
  firstName: string;
  /** The signed-in person's email (lowercase). */
  email: string;
  /** Owners see and do everything; team members (`admin`) run bookings and the website, without money. */
  role: Exclude<AccountRole, "client">;
  isOwner: boolean;
  content: DashboardContent;
  /** Counts the waiting requests and reviews again (after acting on one). */
  refreshRequests: () => void;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

/** The signed-in admin and the dashboard's words (only inside `DashboardShell`). */
export const useDashboard = (): DashboardContextValue => {
  const value = use(DashboardContext);
  if (!value) throw new Error("useDashboard needs DashboardShell");
  return value;
};

type Access = { status: "loading" } | { status: "ready"; role: AccountRole } | { status: "error" };

/**
 * An owners-only page (Payments, Team, Settings): team members get a polite
 * stop instead (the database and backend refuse them anyway).
 */
export function OwnerOnly({ children }: { children: ReactNode }) {
  const { isOwner, content } = useDashboard();
  if (isOwner) return children;
  return (
    <div className="mx-auto mt-10 max-w-md rounded-[2rem] border border-border bg-surface p-7 text-center shadow-sm">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-accent/15 text-accent-ink">
        <LockKeyhole className="size-6" aria-hidden />
      </span>
      <h1 className="mt-4 font-display text-2xl font-semibold text-fg">{content.gate.ownerOnlyTitle}</h1>
      <p className="mt-2 text-sm text-muted">{content.gate.ownerOnlyText}</p>
      <Link href="/dashboard/" className={cn(buttonClasses({ variant: "secondary" }), "mt-6")}>
        {content.gate.ownerOnlyBack}
      </Link>
    </div>
  );
}

/** The account page, where signing in happens (in the site's default language). */
const accountPath = `/${i18nConfig.defaultLocale}/account/`;

/** A centred card for the states before the dashboard itself. */
function GateCard({ children }: { children: ReactNode }) {
  return <div className="mx-auto mt-16 max-w-md rounded-[2rem] border border-border bg-surface p-7 text-center shadow-sm">{children}</div>;
}

/**
 * The dashboard's frame and access check. Signed in as the owner or an
 * admin: a sidebar on computers and a tab bar on phones, with the number of
 * requests waiting, publishing (`PublishProvider`), toasts, and the page. Signed out → a sign-in link that
 * comes back here; signed in without access → a polite stop. The database
 * decides what anyone can read (row-level security) and the backend checks
 * every action again, so this check only picks the screen.
 */
export function DashboardShell({ content, children }: { content: DashboardContent; children: ReactNode }) {
  const session = useSession();
  const pathname = usePathname();
  const [access, setAccess] = useState<Access>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [counts, setCounts] = useState<NavCounts>({ bookings: 0, reviews: 0, live: 0 });
  const userId = session.status === "signed-in" ? session.session.user.id : null;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadRole().then(
      (role) => {
        if (!active) return;
        setAccess({ status: "ready", role });
        // The website's menus then offer the dashboard (or stop offering it).
        rememberStaff(role !== "client");
      },
      () => active && setAccess({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  const allowed = session.status === "signed-in" && access.status === "ready" && access.role !== "client";

  const refreshRequests = useCallback(() => {
    countRequests().then((bookings) => setCounts((current) => ({ ...current, bookings })), () => undefined);
    countPendingReviews().then((reviews) => setCounts((current) => ({ ...current, reviews })), () => undefined);
  }, []);

  // The badge follows every page change, and coming back to the tab.
  useEffect(() => {
    if (!allowed) return;
    const frame = requestAnimationFrame(refreshRequests);
    window.addEventListener("focus", refreshRequests);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("focus", refreshRequests);
    };
  }, [allowed, pathname, refreshRequests]);

  // Live's green badge: how many are on the website now, every 30 seconds while the tab shows (one small read, no Realtime).
  useEffect(() => {
    if (!allowed || !INSIGHTS_ON) return;
    let active = true;
    const read = () => {
      if (document.visibilityState === "hidden") return;
      loadLiveCount().then((live) => active && setCounts((current) => (current.live === live ? current : { ...current, live })), () => undefined);
    };
    const onShow = () => {
      if (document.visibilityState === "visible") read();
    };
    const frame = requestAnimationFrame(read);
    const timer = window.setInterval(read, LIVE_BADGE_MS);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [allowed]);

  const meta = session.status === "signed-in" ? (session.session.user.user_metadata as { full_name?: string; name?: string }) : {};
  const fullName = (meta.full_name ?? meta.name ?? "").trim();
  const email = session.status === "signed-in" ? (session.session.user.email ?? "").toLowerCase() : "";
  const person = { name: fullName, email, initial: Array.from(fullName || email || "?")[0]?.toUpperCase() ?? "?" };

  const leave = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  };

  let body: ReactNode;
  let context: DashboardContextValue | null = null;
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
  } else if (!allowed || access.status !== "ready" || access.role === "client") {
    body = (
      <GateCard>
        <ShieldAlert className="mx-auto size-10 text-accent-ink" aria-hidden />
        <h1 className="mt-4 font-display text-2xl font-semibold text-fg">{content.gate.notAllowedTitle}</h1>
        <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{fillTemplate(content.gate.notAllowedText, { email })}</p>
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
    context = {
      session: session.session,
      token: session.session.access_token,
      firstName: firstNameOf(fullName),
      email,
      role: access.role,
      isOwner: access.role === "owner",
      content,
      refreshRequests,
    };
    body = children;
  }

  const navProps = { content, counts, person, signingOut, onSignOut: leave, isOwner: access.status === "ready" && access.role === "owner" };

  const frame = (
      <div className={cn("min-h-dvh", allowed && "lg:pl-64")}>
        {allowed ? <DashboardSidebar {...navProps} /> : null}
        <header className={cn("sticky top-0 z-30 border-b border-border bg-bg/90 backdrop-blur", allowed && "lg:hidden")}>
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
            <Link
              href="/dashboard/"
              className="flex min-w-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Logo variant="mark" className="size-8 shrink-0" />
              <span className="truncate font-display text-lg font-semibold text-fg">{content.brand}</span>
            </Link>
            <div className="flex items-center gap-1">
              {context ? <PublishPill /> : null}
              <a
                href={`/${i18nConfig.defaultLocale}/`}
                aria-label={content.nav.site}
                className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ExternalLink className="size-4" aria-hidden />
                <span className="hidden sm:inline">{content.nav.site}</span>
              </a>
            </div>
          </div>
        </header>
        <main id="main" className={cn("mx-auto max-w-7xl px-4 pt-5", allowed ? "pb-36 sm:px-6 lg:px-8 lg:pb-24 lg:pt-9" : "pb-16")}>
          {body}
        </main>
        {allowed ? <DashboardTabBar {...navProps} /> : null}
        {context ? <PublishSheet /> : null}
      </div>
  );

  return (
    <Toaster dismissLabel={content.common.dismiss}>
      {/* The dashboard loads Framer Motion's layout features too (lists that reorder smoothly). */}
      <LazyMotion features={domMax} strict>
        {context ? (
          <DashboardContext value={context}>
            <PublishProvider token={context.token}>{frame}</PublishProvider>
          </DashboardContext>
        ) : (
          frame
        )}
      </LazyMotion>
    </Toaster>
  );
}
