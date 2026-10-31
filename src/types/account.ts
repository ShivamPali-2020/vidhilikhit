/**
 * Types for signing in and the client account (`/account/`).
 * Database rows themselves are described in `./database.ts`.
 */
import type { BirthDetails } from "./astro";
import type { BookingStatus, Gender, PaymentStatus } from "./database";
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
 * touches (greeting, avatar, their rashi). A hint only — never used to decide
 * what anyone may see; the database does that.
 */
export type Me = {
  firstName: string;
  /** One letter for the avatar: from the name, else the email. */
  initial: string;
  gender: Gender | null;
  /** Moon sign from their birth details (0 = Mesh … 11 = Meen), when known. */
  moonSign: number | null;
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
  /** Its Razorpay payment (held, charged, refunded), when there is one. */
  payment: { status: PaymentStatus; refundedPaise: number } | null;
};

/** A booking as the owner sees it on the account page: with the client's contact and details. */
export type OwnerBooking = AccountBooking & {
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  birth: BirthDetails | null;
  partner: BirthDetails | null;
  address: string;
  question: string;
};

/** A chart kept in the account. */
export type SavedKundli = {
  id: string;
  label: string;
  birth: BirthDetails;
  createdAt: string;
};
