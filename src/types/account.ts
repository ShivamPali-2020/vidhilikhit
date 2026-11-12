/**
 * Types for signing in and the client account (`/account/`).
 * Database rows themselves are described in `./database.ts`.
 */
import type { SentFile } from "./api";
import type { BirthDetails } from "./astro";
import type { BookingPaidBy, BookingStatus, Gender, PaymentStatus } from "./database";
import type { Locale } from "./i18n";

/** Where someone belongs after signing in (`public.my_role()`). */
export type AccountRole = "owner" | "admin" | "client";

/** What the account page shows and edits about the person. */
export type AccountProfile = {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  locale: Locale;
  /** Their own birth details, used to fill the tools and booking forms. */
  birthDetails: BirthDetails | null;
  /** Puts their own details on the right side of Kundli Milan. */
  gender: Gender | null;
};

/**
 * What this device remembers about the signed-in person, for small personal
 * touches (greeting, avatar, their rashi). A hint only - never used to decide
 * what anyone may see; the database does that.
 */
export type Me = {
  firstName: string;
  /** One letter for the avatar: from the name, else the email. */
  initial: string;
  gender: Gender | null;
  /** Moon sign from their birth details (0 = Mesh … 11 = Meen), when known. */
  moonSign: number | null;
  /** Siddhesh or his team (owner or admin): the menus offer the dashboard. */
  staff: boolean;
};

/** One booking in the account's list. */
export type AccountBooking = {
  id: string;
  reference: string;
  serviceSlug: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  amountPaise: number;
  meetUrl: string | null;
  /** While awaiting approval: Siddhesh confirms before this. */
  confirmBy: string | null;
  /** Its online payment (held, charged, refunded), when there is one. */
  payment: { status: PaymentStatus; refundedPaise: number } | null;
  /** Online (through the payment gateway), paid to Siddhesh directly, free, or covered by a plan credit. */
  paidBy: BookingPaidBy;
  /** The plan name when booked with a subscription credit (`paidBy === "subscription"`). */
  planLabel: string | null;
  /** Made by the client on the website (not by Siddhesh in the dashboard): a free one of theirs (an offer) they can cancel. */
  ownBooking: boolean;
  /** The offer it was booked with ("Diwali offer · DIWALI") and what it took off; what a gateway's offer took off. */
  offer: { label: string; discountPaise: number } | null;
  gatewayDiscountPaise: number;
  /** A payment link Siddhesh sent: pay before this to confirm (null otherwise). */
  payBy: string | null;
  /** What Siddhesh shared after the session (a note and files), when he has. */
  notes: { body: string; files: SentFile[] } | null;
  /** A combo: how many consultations the sitting covers (null for a single consultation). */
  consultations: number | null;
};

/** A chart kept in the account. */
export type SavedKundli = {
  id: string;
  label: string;
  birth: BirthDetails;
  createdAt: string;
};
