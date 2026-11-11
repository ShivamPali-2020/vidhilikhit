"use client";

import type { Session } from "@supabase/supabase-js";
import { LayoutDashboard, LogOut, RotateCw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NightBand } from "@/components/common/astro/NightBand";
import { loadDrafts, saveDrafts } from "@/components/common/astro/saved-birth";
import { SAVED_KEYS, SELF } from "@/components/common/astro/use-saved-drafts";
import { InstallApp } from "@/components/common/app/InstallApp";
import { PushToggle } from "@/components/common/app/PushToggle";
import { Button } from "@/components/common/Button";
import { loadAccount, type AccountData } from "@/lib/account/account-data";
import { signOut } from "@/lib/account/auth";
import { firstNameOf, rememberProfile } from "@/lib/account/me";
import { fillTemplate } from "@/lib/format";
import type { AccountBooking, AccountProfile, BirthDetails, SavedKundli } from "@/types";
import { AccountBookings } from "./AccountBookings";
import { AccountForYou } from "./AccountForYou";
import { AccountJourney } from "./AccountJourney";
import { AccountPlans } from "./AccountPlans";
import type { AccountViewProps } from "./AccountView";
import { AccountLoading } from "./AccountView";
import { MarketingToggle } from "./MarketingToggle";
import { ProfileForm } from "./ProfileForm";
import { SavedKundlis } from "./SavedKundlis";

type AccountHomeProps = AccountViewProps & { session: Session };

type LoadState = { status: "loading" } | { status: "error" } | { status: "ready"; data: AccountData; loadedAt: number };

/**
 * Fills this device's tool forms with the account's birth details, unless the
 * device already has its own - so signing in on a new phone brings them along.
 */
const bringBirthToDevice = (birth: BirthDetails | null) => {
  if (birth && !loadDrafts(SAVED_KEYS.self, SELF)) saveDrafts(SAVED_KEYS.self, { self: birth });
};

/** The signed-in account: a welcome band, then bookings, saved kundlis, the profile form, offers by email, and the app (install, notifications). */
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
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const userId = session.user.id;

  useEffect(() => {
    let active = true;
    loadAccount(userId).then(
      (data) => {
        if (!active) return;
        setLoad({ status: "ready", data, loadedAt: Date.now() });
        bringBirthToDevice(data.profile.birthDetails);
        void rememberProfile(data.profile, data.role !== "client");
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((count) => count + 1);
  };

  const bookingChanged = (booking: AccountBooking) =>
    setLoad((current) =>
      current.status === "ready"
        ? { ...current, data: { ...current.data, bookings: current.data.bookings.map((item) => (item.id === booking.id ? booking : item)) } }
        : current,
    );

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

  return (
    <div className="space-y-6">
      <NightBand>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-gold font-display text-2xl font-bold text-brand-indigo ring-4 ring-brand-ivory/10 md:size-16"
            >
              {(Array.from(firstName || email)[0] ?? "").toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 id={titleId} className="break-words font-display text-2xl font-semibold leading-tight text-brand-ivory md:text-3xl">
                {firstName ? fillTemplate(a.greeting, { name: firstName }) : a.greetingNoName}
              </h1>
              <p className="mt-1 break-all text-sm text-brand-lavender">{fillTemplate(a.signedInAs, { email })}</p>
              {role !== "client" ? (
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-gold/15 px-2.5 py-0.5 text-xs font-semibold text-brand-gold ring-1 ring-brand-gold/30">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  {a.roles[role]}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              await signOut();
            }}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full border border-brand-ivory/30 px-5 text-sm font-medium text-brand-ivory transition-colors hover:border-brand-ivory/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold disabled:opacity-60 sm:self-auto"
          >
            <LogOut className="size-4" aria-hidden />
            {a.signOut}
          </button>
        </div>
        {role !== "client" ? (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-brand-ivory/[0.06] px-4 py-3 ring-1 ring-brand-ivory/10 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-brand-lavender">{a.adminNote}</p>
            <Link
              href="/dashboard/"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-brand-gold px-5 text-sm font-semibold text-brand-indigo transition-colors hover:bg-brand-gold/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory"
            >
              <LayoutDashboard className="size-4" aria-hidden />
              {a.openDashboard}
            </Link>
          </div>
        ) : null}
      </NightBand>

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
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <AccountJourney bookings={load.data.bookings} content={a.journey} locale={locale} />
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
            />
            <AccountForYou
              birth={load.data.profile.birthDetails}
              content={a.forYou}
              rashiNames={rashiNames}
              locale={locale}
            />
            <AccountBookings
              bookings={load.data.bookings}
              content={a.bookings}
              serviceNames={serviceNames}
              locale={locale}
              now={load.loadedAt}
              token={session.access_token}
              onChange={bookingChanged}
              formLabels={formLabels}
              phoneLabels={phoneLabels}
            />
            <SavedKundlis
              kundlis={load.data.kundlis}
              onChange={setKundlis}
              content={a.kundlis}
              formLabels={formLabels}
              locale={locale}
            />
          </div>
          <div className="space-y-6">
            <ProfileForm
              profile={load.data.profile}
              content={a.profile}
              formLabels={formLabels}
              phoneLabels={phoneLabels}
              locale={locale}
              languages={languages}
              onSaved={profileSaved}
            />
            <div className="rounded-3xl border border-border bg-surface p-5 empty:hidden">
              <MarketingToggle labels={a.marketing} />
            </div>
            <div className="space-y-4 rounded-3xl border border-border bg-surface p-5 empty:hidden">
              <PushToggle labels={appLabels.notifications} token={session.access_token} locale={locale} />
              <InstallApp labels={appLabels} className="w-full sm:w-auto" />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
