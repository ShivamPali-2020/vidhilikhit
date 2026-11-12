"use client";

import type { Session } from "@supabase/supabase-js";
import { Bookmark, CalendarDays, Crown, LayoutGrid, RotateCw, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InstallApp } from "@/components/common/app/InstallApp";
import { PushToggle } from "@/components/common/app/PushToggle";
import { Button } from "@/components/common/Button";
import { loadDrafts, saveDrafts } from "@/components/common/astro/saved-birth";
import { SAVED_KEYS, SELF } from "@/components/common/astro/use-saved-drafts";
import { useMe } from "@/hooks/use-me";
import { loadAccount, loadAccountBookingsSummary, loadMyBadges, loadMySubscriptions, type AccountBookingsSummary, type AccountData } from "@/lib/account/account-data";
import { signOut } from "@/lib/account/auth";
import { firstNameOf, rememberProfile } from "@/lib/account/me";
import type { BadgeColor, BadgeOverrides, BadgeSetting } from "@/lib/clients/badges";
import { cn } from "@/lib/utils/cn";
import type { AccountProfile, BirthDetails, ClientSubscription, PlanWords, SavedKundli } from "@/types";
import { AccountBookings } from "./AccountBookings";
import { AccountForYou } from "./AccountForYou";
import { AccountHero, type AccountTab } from "./AccountHero";
import type { AccountJourneyData } from "./AccountJourney";
import { AccountOverview } from "./AccountOverview";
import { AccountPlans } from "./AccountPlans";
import type { AccountViewProps } from "./AccountView";
import { AccountLoading } from "./AccountView";
import { MarketingToggle } from "./MarketingToggle";
import { ProfileForm } from "./ProfileForm";
import { SavedKundlis } from "./SavedKundlis";

type AccountHomeProps = AccountViewProps & { session: Session };

type BadgesState = { settings: BadgeSetting[]; tags: { name: PlanWords; color: BadgeColor }[]; overrides: BadgeOverrides };

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      data: AccountData;
      plans: ClientSubscription[];
      badges: BadgesState;
      loadedAt: number;
    };

const EMPTY_BADGES: BadgesState = { settings: [], tags: [], overrides: {} };

/** Loads profile/bookings/kundlis together with plans and loyalty badges in parallel. */
const loadSanctuaryData = async (userId: string) => {
  const [data, plans, badges] = await Promise.all([
    loadAccount(userId),
    loadMySubscriptions().catch(() => [] as ClientSubscription[]),
    loadMyBadges().catch(() => EMPTY_BADGES),
  ]);
  return { data, plans, badges };
};

/**
 * Fills this device's tool forms with the account's birth details, unless the
 * device already has its own - so signing in on a new phone brings them along.
 */
const bringBirthToDevice = (birth: BirthDetails | null) => {
  if (birth && !loadDrafts(SAVED_KEYS.self, SELF)) saveDrafts(SAVED_KEYS.self, { self: birth });
};

/** Maps safe URL hashes (`#plans`, `#bookings`, `#account-profile`…) to a tab. */
const tabFromHash = (hash: string): AccountTab | null => {
  switch (hash.replace(/^#/, "").toLowerCase()) {
    case "overview":
      return "overview";
    case "bookings":
      return "bookings";
    case "plans":
      return "plans";
    case "kundlis":
    case "account-kundlis":
      return "kundlis";
    case "details":
    case "profile":
    case "account-profile":
      return "details";
    default:
      return null;
  }
};

/**
 * The signed-in account sanctuary: a Cosmic `NightBand` hero with live pulse
 * tiles, followed by workspace tabs (Overview, Bookings, Plans, Saved kundlis,
 * Details & alerts) so every view fills the laptop width cleanly.
 */
export function AccountHome({
  session,
  titleId,
  content,
  formLabels,
  phoneLabels,
  locale,
  serviceNames,
  bookableServices,
  bookingLabels,
  languages,
  rashiNames,
  appLabels,
}: AccountHomeProps) {
  const a = content.account;
  const me = useMe();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [requestedTab, setRequestedTab] = useState<AccountTab>(() =>
    typeof window === "undefined" ? "overview" : (tabFromHash(window.location.hash) ?? "overview"),
  );
  const panelRef = useRef<HTMLDivElement>(null);
  const userId = session.user.id;

  useEffect(() => {
    let active = true;
    loadSanctuaryData(userId).then(
      ({ data, plans, badges }) => {
        if (!active) return;
        setLoad({ status: "ready", data, plans, badges, loadedAt: Date.now() });
        bringBirthToDevice(data.profile.birthDetails);
        void rememberProfile(data.profile, data.role !== "client");
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  useEffect(() => {
    const syncHash = () => {
      const target = tabFromHash(window.location.hash);
      if (target) setRequestedTab(target);
    };
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const selectTab = (next: AccountTab, scrollToPanel = false) => {
    setRequestedTab(next);
    if (typeof window !== "undefined") {
      const base = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, "", next === "overview" ? base : `${base}#${next}`);
    }
    if (scrollToPanel && panelRef.current && panelRef.current.getBoundingClientRect().top < 84) {
      panelRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((count) => count + 1);
  };

  const refreshInBackground = () => {
    void loadSanctuaryData(userId).then(
      ({ data, plans, badges }) => setLoad({ status: "ready", data, plans, badges, loadedAt: Date.now() }),
      () => undefined,
    );
  };

  const summaryChanged = (next: AccountBookingsSummary) =>
    setLoad((current) =>
      current.status === "ready" ? { ...current, data: { ...current.data, bookingsSummary: next }, loadedAt: Date.now() } : current,
    );

  const refreshBookingsSummary = () => {
    void loadAccountBookingsSummary().then(summaryChanged, () => undefined);
  };

  const setKundlis = (update: (kundlis: SavedKundli[]) => SavedKundli[]) =>
    setLoad((current) =>
      current.status === "ready" ? { ...current, data: { ...current.data, kundlis: update(current.data.kundlis) } } : current,
    );

  const profileSaved = (profile: AccountProfile) => {
    setLoad((current) => (current.status === "ready" ? { ...current, data: { ...current.data, profile } } : current));
    void rememberProfile(profile);
  };

  const metaName = session.user.user_metadata as { full_name?: string; name?: string };
  const fullName = load.status === "ready" ? load.data.profile.fullName : (metaName.full_name ?? metaName.name ?? "");
  const firstName = firstNameOf(fullName);
  const email = session.user.email ?? "";
  const role = load.status === "ready" ? load.data.role : "client";
  const moonSign = load.status === "ready" ? (load.data.profile.birthDetails ? (me?.moonSign ?? null) : null) : (me?.moonSign ?? null);

  const hasPlans = load.status === "ready" && load.plans.length > 0;
  const activeTab: AccountTab = requestedTab === "plans" && !hasPlans ? "overview" : requestedTab;

  const summary = load.status === "ready" ? load.data.bookingsSummary : null;
  const upcomingCount = summary?.counts.upcoming ?? 0;
  const totalBookingsCount = summary?.counts.all ?? 0;

  const tabs: { id: AccountTab; label: string; icon: typeof LayoutGrid; badge?: number }[] =
    load.status === "ready"
      ? [
          { id: "overview", label: a.tabs.overview, icon: LayoutGrid },
          {
            id: "bookings",
            label: a.tabs.bookings,
            icon: CalendarDays,
            badge: upcomingCount > 0 ? upcomingCount : totalBookingsCount > 0 ? totalBookingsCount : undefined,
          },
          ...(hasPlans ? [{ id: "plans" as const, label: a.tabs.plans, icon: Crown, badge: load.plans.length }] : []),
          {
            id: "kundlis",
            label: a.tabs.kundlis,
            icon: Bookmark,
            badge: load.data.kundlis.length > 0 ? load.data.kundlis.length : undefined,
          },
          { id: "details", label: a.tabs.details, icon: SlidersHorizontal },
        ]
      : [];

  const journeyData: AccountJourneyData | null =
    load.status === "ready"
      ? { settings: load.badges.settings, tags: load.badges.tags, overrides: load.badges.overrides, plans: load.plans }
      : null;

  return (
    <div className="space-y-6">
      <AccountHero
        titleId={titleId}
        content={a}
        locale={locale}
        firstName={firstName}
        email={email}
        role={role}
        moonSign={moonSign}
        rashiNames={rashiNames}
        bookingsSummary={summary}
        plans={load.status === "ready" ? load.plans : null}
        badges={load.status === "ready" ? load.badges : null}
        serviceNames={serviceNames}
        now={load.status === "ready" ? load.loadedAt : 0}
        ready={load.status === "ready"}
        signingOut={signingOut}
        onSignOut={async () => {
          setSigningOut(true);
          await signOut();
        }}
        onSelectTab={selectTab}
      />

      {load.status === "loading" ? <AccountLoading label={a.loading} /> : null}
      {load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{a.loadError}</p>
          <Button variant="secondary" onClick={retry} className="mt-4">
            <RotateCw className="size-4" aria-hidden />
            {a.retry}
          </Button>
        </div>
      ) : null}

      {load.status === "ready" ? (
        <div className="space-y-6">
          <nav
            role="tablist"
            aria-label={a.tabs.overview}
            className="grid grid-cols-2 gap-2 rounded-[1.5rem] border border-border bg-surface p-2 md:flex md:flex-wrap md:items-center md:gap-1.5 md:rounded-2xl md:p-1.5"
          >
            {tabs.map((tab, index) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              const spanOddLast = tabs.length % 2 === 1 && index === tabs.length - 1;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`account-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`account-panel-${tab.id}`}
                  onClick={() => selectTab(tab.id)}
                  className={cn(
                    "inline-flex min-h-[44px] min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm md:flex-1 md:justify-center md:border-transparent md:px-4 md:py-2.5",
                    spanOddLast && "col-span-2 md:col-span-1",
                    selected
                      ? "border-primary bg-primary text-on-primary shadow-sm"
                      : "border-border/60 bg-bg/70 text-fg/80 hover:bg-subtle hover:text-fg md:bg-transparent md:text-muted",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className="leading-snug">{tab.label}</span>
                  </span>
                  {tab.badge !== undefined ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                        selected ? "bg-on-primary/15 text-on-primary" : "bg-subtle text-muted",
                      )}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div
            ref={panelRef}
            role="tabpanel"
            id={`account-panel-${activeTab}`}
            aria-labelledby={`account-tab-${activeTab}`}
            className="scroll-mt-24"
          >
            {activeTab === "overview" ? (
              <AccountOverview
                content={a}
                profile={load.data.profile}
                bookingsSummary={load.data.bookingsSummary}
                kundlis={load.data.kundlis}
                plans={load.plans}
                journeyData={journeyData}
                serviceNames={serviceNames}
                bookableServices={bookableServices}
                bookingLabels={bookingLabels}
                rashiNames={rashiNames}
                formLabels={formLabels}
                phoneLabels={phoneLabels}
                locale={locale}
                token={session.access_token}
                now={load.loadedAt}
                onKundlisChange={setKundlis}
                onPlansReload={refreshInBackground}
                onSelectTab={(tab) => selectTab(tab, true)}
              />
            ) : null}

            {activeTab === "bookings" ? (
              <AccountBookings
                summary={load.data.bookingsSummary}
                content={a.bookings}
                retryLabel={a.retry}
                serviceNames={serviceNames}
                locale={locale}
                now={load.loadedAt}
                token={session.access_token}
                onSummaryRefresh={refreshBookingsSummary}
                formLabels={formLabels}
                phoneLabels={phoneLabels}
              />
            ) : null}

            {activeTab === "plans" && hasPlans ? (
              <AccountPlans
                content={a.plans}
                services={bookableServices}
                serviceNames={serviceNames}
                bookingLabels={bookingLabels}
                contact={{ name: load.data.profile.fullName, phone: load.data.profile.phone }}
                savedBirth={load.data.profile.birthDetails}
                locale={locale}
                token={session.access_token}
                formLabels={formLabels}
                phoneLabels={phoneLabels}
                plans={load.plans}
                onReload={refreshInBackground}
              />
            ) : null}

            {activeTab === "kundlis" ? (
              <SavedKundlis
                kundlis={load.data.kundlis}
                onChange={setKundlis}
                content={a.kundlis}
                formLabels={formLabels}
                locale={locale}
              />
            ) : null}

            {activeTab === "details" ? (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <ProfileForm
                  profile={load.data.profile}
                  content={a.profile}
                  formLabels={formLabels}
                  phoneLabels={phoneLabels}
                  locale={locale}
                  languages={languages}
                  onSaved={profileSaved}
                />
                <div className="space-y-6">
                  <section aria-labelledby="account-preferences" className="space-y-5 rounded-[2rem] border border-border bg-surface p-5 md:p-6">
                    <div>
                      <h2 id="account-preferences" className="font-display text-xl font-semibold text-fg">
                        {a.preferences.title}
                      </h2>
                      <p className="mt-1 text-sm text-muted">{a.preferences.text}</p>
                    </div>
                    <div className="space-y-5 border-t border-border pt-5">
                      <MarketingToggle labels={a.marketing} />
                      <PushToggle labels={appLabels.notifications} token={session.access_token} locale={locale} />
                      <InstallApp labels={appLabels} className="w-full sm:w-auto" />
                    </div>
                  </section>
                  {load.data.profile.birthDetails ? (
                    <AccountForYou
                      birth={load.data.profile.birthDetails}
                      content={a.forYou}
                      rashiNames={rashiNames}
                      locale={locale}
                    />
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
