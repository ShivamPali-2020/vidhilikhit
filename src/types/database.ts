/**
 * The Supabase database, as supabase-js sees it (typed `.from()` and `.rpc()`
 * calls). Written by hand to match `supabase/migrations/`; once the project is
 * linked it can be regenerated with
 * `npx supabase gen types typescript --linked > src/types/database.ts`.
 *
 * Self-contained (no imports), so the backend can use it too.
 */

/** A JSON value stored in a `jsonb` column. */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

/** Where a booking stands (`public.booking_status`). */
export type BookingStatus =
  | "held"
  | "awaiting_approval"
  | "confirmed"
  | "completed"
  | "no_show"
  | "declined"
  | "refund_pending"
  | "refunded"
  | "expired";

/** Gender on a profile (`profiles.gender`); Kundli Milan fills the person's own side from it. */
export type Gender = "male" | "female";

type ProfileRow = {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  locale: "en" | "hi" | "mr";
  birth_details: Json | null;
  gender: Gender | null;
  /** When the welcome email went out (`claim_welcome()`); null until then. */
  welcomed_at: string | null;
  created_at: string;
  updated_at: string;
};

type BookingRow = {
  id: string;
  reference: string;
  user_id: string | null;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  status: BookingStatus;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  locale: "en" | "hi" | "mr";
  details: Json;
  amount_paise: number;
  meet_url: string | null;
  hold_expires_at: string | null;
  created_at: string;
  updated_at: string;
};

type BookingEventRow = {
  id: number;
  booking_id: string;
  kind: string;
  from_status: BookingStatus | null;
  to_status: BookingStatus | null;
  note: string | null;
  created_at: string;
};

type SavedKundliRow = {
  id: string;
  user_id: string;
  label: string;
  birth: Json;
  created_at: string;
};

type AdminEmailRow = {
  email: string;
  is_owner: boolean;
  created_at: string;
};

/** The `public` schema in supabase-js's format. */
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Partial<ProfileRow> & Pick<ProfileRow, "id" | "email">;
        Update: Partial<Pick<ProfileRow, "full_name" | "phone" | "locale" | "birth_details" | "gender">>;
        Relationships: [];
      };
      bookings: {
        Row: BookingRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      booking_events: {
        Row: BookingEventRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      saved_kundlis: {
        Row: SavedKundliRow;
        Insert: Pick<SavedKundliRow, "label" | "birth"> & Partial<Pick<SavedKundliRow, "id" | "user_id" | "created_at">>;
        Update: Partial<Pick<SavedKundliRow, "label">>;
        Relationships: [];
      };
      admin_emails: {
        Row: AdminEmailRow;
        Insert: Pick<AdminEmailRow, "email"> & Partial<Pick<AdminEmailRow, "is_owner">>;
        Update: never;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      my_role: { Args: Record<string, never>; Returns: "owner" | "admin" | "client" };
      claim_my_bookings: { Args: Record<string, never>; Returns: number };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_owner: { Args: Record<string, never>; Returns: boolean };
      claim_welcome: {
        Args: Record<string, never>;
        Returns: Pick<ProfileRow, "email" | "full_name" | "locale" | "gender">[];
      };
      release_welcome: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: { booking_status: BookingStatus };
    CompositeTypes: { [_ in never]: never };
  };
};
