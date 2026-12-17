/**
 * The Supabase database, as supabase-js sees it (typed `.from()` and `.rpc()`
 * calls). Written by hand to match `supabase/migrations/`; once the project is
 * linked it can be regenerated with
 * `npx supabase gen types typescript --linked > src/types/database.ts`.
 *
 * Self-contained (no imports), so the backend can use it too.
 */

/** A JSON value stored in a `jsonb` column. */
/** The period every Insights function takes (src/lib/insights/periods.ts). */
type InsightsArgs = { p_from: string; p_to: string; p_prev_from: string; p_prev_to: string; p_unit: string };

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

/** How a booking is paid (`bookings.paid_by`). */
export type BookingPaidBy = "online" | "outside" | "free" | "subscription";

/** How money paid to Siddhesh directly came (`bookings.paid_via`, a booking paid `outside`). */
export type DirectPaymentMethod = "upi" | "bank_transfer" | "cash" | "card" | "other";

/** How money paid directly came and its reference, as owners read them (each null when not given). */
export type DirectPaymentDetails = { method: DirectPaymentMethod | null; reference: string | null };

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
  | "expired"
  | "cancelled";

/** Where an online payment stands (`public.payment_status`): held when authorised, charged when captured. */
export type PaymentStatus = "created" | "authorized" | "captured" | "failed" | "refunded";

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
  /** A client the team added (the backend made their account, or they had one): who, as the team knows them, and when; null otherwise. */
  added_by: string | null;
  added_by_name: string | null;
  added_at: string | null;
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
  /** Not readable from the website (column grant): owners and the booking's client get it through `booking_amounts()`. */
  amount_paise: number;
  meet_url: string | null;
  hold_expires_at: string | null;
  /** Free time kept after the session; `busy_until` = `ends_at` + this. */
  gap_minutes: number;
  busy_until: string;
  /** While awaiting approval: confirm before this, or it is declined. */
  confirm_by: string | null;
  calendar_event_id: string | null;
  /** The admin who made it in the dashboard; null when the client booked on the website. */
  made_by: string | null;
  /** online: through the payment gateway; outside: paid to Siddhesh directly; free: no charge. */
  paid_by: BookingPaidBy;
  /**
   * Paid directly (`paid_by` = outside): how, and the payment's reference (a
   * UPI transaction id, a bank reference, a receipt number) for invoices. Not
   * readable from the website: owners get them through `booking_direct_payments()`.
   */
  paid_via: DirectPaymentMethod | null;
  paid_reference: string | null;
  /** The offer it was booked with (a snapshot: "Diwali offer · DIWALI"), and an offer at the payment gateway (its name or id). */
  offer_id: string | null;
  offer_label: string | null;
  gateway_offer: string | null;
  /** Not readable from the website: through `booking_amounts()`, like `amount_paise`. */
  list_price_paise: number | null;
  offer_discount_paise: number;
  gateway_discount_paise: number;
  /** The offer as it was when booked (`BookedOffer`), and a gateway's offer as it reported it (`GatewayOfferDetails`): through `booking_amounts()` too. */
  offer_details: Json | null;
  gateway_offer_details: Json | null;
  /** A combo booking: `{ consultations, form }` as it was when booked (`ComboSnapshot`); its answers are in `details.answers`. */
  combo: Json | null;
  /** A single consultation's extra questions as they were when booked (a form list); their answers are in `details.answers`. */
  questions: Json | null;
  /** Paid with a credit of this subscription (`paid_by` = subscription), from this line; the plan's name when booked. */
  subscription_id: string | null;
  subscription_line: string | null;
  plan_label: string | null;
  /** A waiting request's grey event in Google Calendar (backend only), and a session changed there (`CalendarFlag`). */
  request_event_id: string | null;
  calendar_flag: Json | null;
  created_at: string;
  updated_at: string;
};

type PaymentRow = {
  id: string;
  booking_id: string;
  /** The gateway the order was made with (`PaymentProviderId`), and its ids there. */
  provider: string;
  provider_order_id: string;
  provider_payment_id: string | null;
  /** What the gateway charged; `order_paise` is what the order asked when that was less (the gateway's own offer). */
  amount_paise: number;
  order_paise: number | null;
  gateway_offer: string | null;
  gateway_offer_details: Json | null;
  refunded_paise: number;
  status: PaymentStatus;
  method: string | null;
  authorized_at: string | null;
  captured_at: string | null;
  /** Why the last attempt failed (the gateway's description), and when. */
  failure_reason: string | null;
  failed_at: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Where a refund stands (`refunds.status`): `owed` = still to refund by hand
 * (the gateway refused it), `pending` = on its way at the gateway,
 * `processed` = back with the client, `failed` = the gateway gave up.
 */
export type RefundState = "owed" | "pending" | "processed" | "failed";

/** How money refunded by hand went back (`refunds.via`): `gateway` = on the gateway's own dashboard. */
export type RefundVia = "gateway" | DirectPaymentMethod;

type RefundRow = {
  id: string;
  /** An online booking's payment; null for a booking paid directly or a plan. */
  payment_id: string | null;
  /** What was refunded: a booking, or a plan or credit pack. */
  booking_id: string | null;
  subscription_id: string | null;
  provider_refund_id: string | null;
  amount_paise: number;
  status: RefundState;
  reason: string;
  /** Done by hand (recorded by an owner), or still to do by hand (`owed`). */
  by_hand: boolean;
  via: RefundVia | null;
  reference: string | null;
  /** The India date the money was sent (by hand). */
  refunded_on: string | null;
  note: string | null;
  /** How much of this refund settled money the site owed. */
  owed_paise: number;
  by_user: string | null;
  by_name: string | null;
  replaced_by_hand: boolean;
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
  /** How the dashboard names this person; empty = show the email. */
  name: string;
  /** Gets booking emails; null = the default (owners yes, admins no). */
  notify: boolean | null;
  /** Gets the Monday Insights email (owners only); null = the default (on). */
  weekly_email: boolean | null;
  /** The Monday email's language. */
  weekly_locale: "en" | "hi" | "mr";
  /** Gets urgent Insights pushes. */
  urgent_push: boolean;
  created_at: string;
};

/** The weekly hours and session rules saved in the dashboard (one row, `id` is always true). */
type AvailabilityRow = {
  id: boolean;
  /** Seven weekdays, Sunday first: `[["10:00", "13:00"], …]` each (IST). */
  hours: Json;
  gap_minutes: number;
  step_minutes: number;
  min_notice_minutes: number;
  max_days_ahead: number;
  updated_at: string;
  updated_by: string | null;
};

type TimeOffRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  note: string;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

/** A saved Marketing link (20261222090000_marketing_links.sql): its ID is the link's `utm_id`. */
type MarketingLinkRow = {
  id: string;
  name: string;
  place: string;
  source: string;
  medium: string | null;
  content: string | null;
  occasion: string | null;
  campaign: string | null;
  page: string;
  lang: "en" | "hi" | "mr";
  offer_code: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};
type MarketingLinkWritable = Pick<MarketingLinkRow, "name" | "place" | "source" | "medium" | "content" | "occasion" | "campaign" | "page" | "lang" | "offer_code" | "archived_at">;

/** A content store document: dashboard edits over the seed files. */
type SiteContentRow = {
  key: string;
  draft: Json;
  published: Json;
  /** Generated: saved changes that aren't live yet. */
  has_changes: boolean;
  updated_at: string;
  updated_by: string | null;
  published_at: string | null;
};

type ContentPublishRow = {
  id: number;
  published_at: string;
  published_by: string | null;
  keys: string[];
};

/** Where a review stands: waiting for approval, on the site, or hidden. */
export type ReviewStatus = "pending" | "approved" | "hidden";

/** A client review (`public.reviews`). */
type ReviewRow = {
  id: string;
  name: string;
  text: string;
  lang: "en" | "hi" | "mr";
  service_slug: string | null;
  place: string | null;
  /** Legacy single highlight (no longer written); the list below is what shows. */
  highlight: string | null;
  /** Phrases shown under the gold marker on the website, each copied exactly from the text. */
  highlights: string[];
  status: ReviewStatus;
  /** client: through the review page; added: typed in by the team with permission; imported: from the old site. */
  source: "client" | "added" | "imported";
  /** Private. */
  email: string | null;
  booking_id: string | null;
  position: number | null;
  approved_at: string | null;
  /** The reviewer's social account (optional): shown on the website only when `social_public`. */
  social_network: "instagram" | "facebook" | "youtube" | "x" | "linkedin" | null;
  social_handle: string | null;
  social_public: boolean;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

/** Who agreed to marketing emails (`public.email_subscribers`; owners read it, without the link's token). */
type EmailSubscriberRow = {
  email: string;
  name: string;
  locale: "en" | "hi" | "mr";
  /** null: never asked; on the list only because a campaign an owner picked them for emailed them. */
  subscribed: boolean | null;
  changed_by: "booking" | "account" | "team" | "link";
  changed_at: string;
  created_at: string;
};

/** A sale or code (`offers`): owners read and write it; the backend prices bookings with it. */
export type OfferRow = {
  id: string;
  name: string;
  kind: "sale" | "code";
  code: string | null;
  discount_type: "percent" | "flat";
  percent: number | null;
  max_discount_paise: number | null;
  flat_paise: number | null;
  services: string[] | null;
  /** With no consultations picked: all, single consultations only, or combos only. */
  applies_to: "all" | "singles" | "combos" | "plans";
  audience: "all" | "new" | "loyal" | "tag" | "chosen";
  tag_id: string | null;
  chosen: string[];
  starts_at: string;
  ends_at: string | null;
  max_uses: number | null;
  per_client: number | null;
  banner: boolean;
  paused: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

/** What owners may write in an offer (column grants). */
type OfferWritable = Omit<OfferRow, "id" | "created_at" | "updated_at">;

/** One recipient of a campaign: owners read it; the backend writes it as it sends. */
type EmailCampaignSendRow = {
  campaign_id: string;
  email: string;
  status: "queued" | "sending" | "sent" | "failed" | "skipped";
  error: string | null;
  claimed_at: string | null;
  sent_at: string | null;
  name: string | null;
  locale: string | null;
  picked: boolean;
};

/** A marketing email (`public.email_campaigns`): owners write drafts; the backend sends and counts. */
type EmailCampaignRow = {
  id: string;
  kind: "offer" | "greeting" | "newsletter" | "blog" | "update";
  subject: string;
  body: string;
  audience: "all" | "chosen" | "loyal" | "tag";
  chosen: string[];
  tag_id: string | null;
  status: "draft" | "scheduled" | "sending" | "sent" | "cancelled";
  send_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  recipients: number;
  sent: number;
  failed: number;
  unsubscribed: number;
  /** Files attached to every email: [{ name, path, size, type }] (stored only until it has gone out). */
  attachments: { name: string; path: string; size: number; type: string }[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

type TeamNoteRow = {
  id: string;
  client_email: string;
  booking_id: string | null;
  body: string;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

/** A file emailed with session notes (only its name and size are kept). */
export type SentFileRow = { name: string; size: number; sent_at: string };

type SessionNoteRow = {
  booking_id: string;
  body: string;
  shared_at: string | null;
  /** Files emailed with the notes, oldest first (written by the backend only). */
  files: SentFileRow[];
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

/** One person on the team, from `public.team()`. */
type TeamRow = {
  email: string;
  name: string;
  is_owner: boolean;
  /** Gets booking emails (the default already applied). */
  notify: boolean;
  /** Gets the Monday Insights email (on only for owners, the default already applied). */
  weekly_email: boolean;
  weekly_locale: "en" | "hi" | "mr";
  /** Gets urgent Insights pushes. */
  urgent_push: boolean;
  added_at: string;
  /** Null until they have signed in. */
  last_sign_in_at: string | null;
};

/** The `public` schema in supabase-js's format. */
/** A `subscription_plans` row (owners only). */
export type SubscriptionPlanRow = {
  id: string;
  name: Json;
  description: Json | null;
  ribbon: Json | null;
  price_paise: number;
  worth_paise: number | null;
  validity_count: number;
  validity_unit: "days" | "months";
  lines: Json;
  shown: boolean;
  active: boolean;
  position: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

type SubscriptionPlanWritable = Pick<SubscriptionPlanRow, "name" | "description" | "ribbon" | "price_paise" | "worth_paise" | "validity_count" | "validity_unit" | "lines" | "shown" | "active" | "position" | "archived_at">;

/** A `client_subscriptions` row as the website reads it (no amount: `subscription_amounts()`). */
export type ClientSubscriptionRow = {
  id: string;
  email: string;
  contact_name: string;
  locale: string;
  plan_id: string | null;
  snapshot: Json;
  starts_at: string;
  ends_at: string;
  status: "active" | "cancelled";
  source: "purchased" | "assigned";
  paid_by: "online" | "outside" | "free";
  /** A plan, or credits given without one (a credit pack). */
  kind: "plan" | "credits";
  assigned_by: string | null;
  note: string | null;
  cancelled_at: string | null;
  created_at: string;
};

/** A `subscription_events` row: a change the team made. */
export type SubscriptionEventRow = {
  id: number;
  subscription_id: string;
  kind: "granted" | "adjusted" | "extended" | "cancelled" | "payment_details" | "refunded" | "refund_changed" | "refund_removed";
  line_id: string | null;
  credits: number | null;
  from_ends_at: string | null;
  to_ends_at: string | null;
  note: string | null;
  by_user: string | null;
  by_name: string | null;
  created_at: string;
};

type SubscriptionLineRow = { subscription_id: string; line_id: string; services: Json; credits: number; adjusted: number; waiting: number; used: number };

import type { BadgeColor, BadgeKind } from "../lib/clients/badges";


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
      payments: {
        Row: PaymentRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      refunds: {
        Row: RefundRow;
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
        Insert: Pick<AdminEmailRow, "email"> & Partial<Pick<AdminEmailRow, "is_owner" | "name" | "notify">>;
        Update: Partial<Pick<AdminEmailRow, "name" | "notify" | "weekly_email" | "weekly_locale" | "urgent_push">>;
        Relationships: [];
      };
      availability: {
        Row: AvailabilityRow;
        Insert: Omit<AvailabilityRow, "id" | "updated_at" | "updated_by"> & Partial<Pick<AvailabilityRow, "id">>;
        Update: Partial<Omit<AvailabilityRow, "id" | "updated_at" | "updated_by">>;
        Relationships: [];
      };
      site_content: {
        Row: SiteContentRow;
        Insert: Pick<SiteContentRow, "key"> & Partial<Pick<SiteContentRow, "draft">>;
        Update: Partial<Pick<SiteContentRow, "draft">>;
        Relationships: [];
      };
      content_publishes: {
        Row: ContentPublishRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      email_subscribers: {
        Row: EmailSubscriberRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      email_campaigns: {
        Row: EmailCampaignRow;
        Insert: Partial<Pick<EmailCampaignRow, "kind" | "subject" | "body" | "audience" | "chosen" | "tag_id">>;
        Update: Partial<Pick<EmailCampaignRow, "kind" | "subject" | "body" | "audience" | "chosen" | "tag_id" | "attachments">>;
        Relationships: [];
      };
      email_campaign_sends: {
        Row: EmailCampaignSendRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      offers: {
        Row: OfferRow;
        Insert: Partial<OfferWritable> & Pick<OfferWritable, "name">;
        Update: Partial<OfferWritable>;
        Relationships: [];
      };
      client_loyalty: {
        Row: { email: string; loyal: boolean; set_at: string; set_by: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      client_badge_overrides: {
        Row: { email: string; kind: BadgeKind; granted: boolean; set_at: string; set_by: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      client_tags: {
        Row: { id: string; name: string; created_at: string; shown: boolean; color: BadgeColor; label: Json | null };
        Insert: { name: string };
        Update: { name?: string; shown?: boolean; color?: BadgeColor; label?: Json | null };
        Relationships: [];
      };
      badge_settings: {
        Row: { kind: BadgeKind; enabled: boolean; name: Json; color: BadgeColor; threshold: number | null; updated_at: string };
        Insert: never;
        Update: { enabled?: boolean; name?: Json; color?: BadgeColor; threshold?: number | null };
        Relationships: [];
      };
      client_tag_members: {
        Row: { tag_id: string; email: string; added_at: string };
        Insert: { tag_id: string; email: string };
        Update: never;
        Relationships: [];
      };
      team_notes: {
        Row: TeamNoteRow;
        Insert: Pick<TeamNoteRow, "client_email" | "body"> & Partial<Pick<TeamNoteRow, "booking_id">>;
        Update: Partial<Pick<TeamNoteRow, "body">>;
        Relationships: [];
      };
      session_notes: {
        Row: SessionNoteRow;
        Insert: Pick<SessionNoteRow, "booking_id"> & Partial<Pick<SessionNoteRow, "body">>;
        Update: Partial<Pick<SessionNoteRow, "body">>;
        Relationships: [];
      };
      reviews: {
        Row: ReviewRow;
        Insert: Pick<ReviewRow, "name" | "text"> &
          Partial<Pick<ReviewRow, "lang" | "service_slug" | "place" | "highlights" | "status" | "source" | "position" | "social_network" | "social_handle" | "social_public">>;
        Update: Partial<Pick<ReviewRow, "name" | "text" | "lang" | "service_slug" | "place" | "highlights" | "status" | "position" | "social_network" | "social_handle" | "social_public">>;
        Relationships: [];
      };
      subscription_plans: {
        Row: SubscriptionPlanRow;
        Insert: Partial<SubscriptionPlanWritable> & Pick<SubscriptionPlanWritable, "name" | "price_paise" | "validity_count" | "validity_unit" | "lines">;
        Update: Partial<SubscriptionPlanWritable>;
        Relationships: [];
      };
      client_subscriptions: {
        Row: ClientSubscriptionRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      subscription_events: {
        Row: SubscriptionEventRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      marketing_links: {
        Row: MarketingLinkRow;
        Insert: Partial<MarketingLinkWritable> & Pick<MarketingLinkWritable, "name" | "place" | "source" | "page">;
        Update: Partial<MarketingLinkWritable>;
        Relationships: [];
      };
      time_off: {
        Row: TimeOffRow;
        Insert: Pick<TimeOffRow, "starts_at" | "ends_at"> & Partial<Pick<TimeOffRow, "all_day" | "note">>;
        Update: Partial<Pick<TimeOffRow, "starts_at" | "ends_at" | "all_day" | "note">>;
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
      team: { Args: Record<string, never>; Returns: TeamRow[] };
      set_owner: { Args: { p_email: string; p_owner: boolean }; Returns: undefined };
      dashboard_bookings: {
        Args: { p_tab?: string; p_query?: string | null; p_limit?: number; p_offset?: number };
        Returns: (Pick<
          BookingRow,
          | "id"
          | "reference"
          | "user_id"
          | "service_slug"
          | "starts_at"
          | "ends_at"
          | "busy_until"
          | "status"
          | "meet_url"
          | "confirm_by"
          | "created_at"
          | "locale"
          | "contact_name"
          | "contact_email"
          | "contact_phone"
          | "details"
          | "made_by"
          | "paid_by"
          | "hold_expires_at"
          | "offer_id"
          | "offer_label"
          | "gateway_offer"
          | "combo"
          | "questions"
          | "subscription_id"
          | "subscription_line"
          | "plan_label"
        > & { total: number })[];
      };
      dashboard_booking_counts: { Args: Record<string, never>; Returns: { requests: number; upcoming: number; past: number; closed: number }[] };
      dashboard_calendar: {
        Args: { p_from: string; p_to: string };
        Returns: (Pick<
          BookingRow,
          | "id"
          | "reference"
          | "service_slug"
          | "starts_at"
          | "ends_at"
          | "busy_until"
          | "status"
          | "confirm_by"
          | "hold_expires_at"
          | "created_at"
          | "contact_name"
          | "contact_email"
          | "contact_phone"
          | "locale"
          | "paid_by"
          | "made_by"
          | "meet_url"
          | "calendar_flag"
        > & { consultations: number | null; amount_paise: number | null })[];
      };
      dashboard_clients: {
        Args: { p_query?: string | null; p_sort?: string; p_answer?: string; p_type?: string | null; p_limit?: number; p_offset?: number };
        Returns: {
          email: string;
          name: string;
          phone: string;
          locale: string;
          bookings: number;
          sessions: number;
          upcoming: string | null;
          last_session: string | null;
          first_booked: string;
          paid_paise: number | null;
          services: string[];
          answer: "yes" | "no" | "notAsked" | null;
          loyal: boolean;
          loyal_by_owner: boolean;
          tag_ids: string[];
          total: number;
        }[];
      };
      dashboard_people: {
        Args: { p_query?: string | null; p_only?: string[] | null; p_tag?: string | null; p_in_tag_only?: boolean; p_limit?: number; p_offset?: number };
        Returns: { email: string; name: string; answer: "yes" | "no" | "notAsked"; in_tag: boolean; total: number; everyone: number; tag_size: number }[];
      };
      dashboard_people_emails: { Args: { p_query?: string | null; p_skip_said_no?: boolean }; Returns: string[] };
      client_tag_sizes: { Args: Record<string, never>; Returns: { tag_id: string; members: number }[] };
      loyal_count: { Args: Record<string, never>; Returns: number };
      campaign_audience_summary: {
        Args: { p_audience: string; p_tag_id?: string | null; p_chosen?: string[]; p_preview?: number; p_unasked?: number };
        Returns: Json;
      };
      campaign_send_counts: {
        Args: { p_campaign: string };
        Returns: { queued: number; sending: number; sent: number; failed: number; skipped: number; total: number }[];
      };
      campaign_sends_page: {
        Args: { p_campaign: string; p_status?: string | null; p_query?: string | null; p_limit?: number; p_offset?: number };
        Returns: {
          campaign_id: string;
          email: string;
          status: "queued" | "sending" | "sent" | "failed" | "skipped";
          error: string | null;
          sent_at: string | null;
          name: string | null;
          locale: string | null;
          picked: boolean | null;
          total: number;
        }[];
      };
      subscribers_page: {
        Args: { p_query?: string | null; p_answer?: string; p_limit?: number; p_offset?: number };
        Returns: {
          email: string;
          name: string;
          locale: string;
          subscribed: boolean;
          changed_by: "booking" | "account" | "team" | "link";
          changed_at: string;
          total: number;
          said_yes: number;
          said_no: number;
        }[];
      };
      offer_usage: { Args: Record<string, never>; Returns: { offer_id: string; uses: number; discount_paise: number; paid_paise: number }[] };
      booking_direct_payments: {
        Args: { p_ids: string[] };
        Returns: { id: string; paid_via: DirectPaymentMethod | null; paid_reference: string | null }[];
      };
      booking_amounts: {
        Args: { p_ids: string[] };
        Returns: {
          id: string;
          amount_paise: number;
          list_price_paise: number | null;
          offer_discount_paise: number;
          gateway_discount_paise: number;
          offer_details?: Json | null;
          gateway_offer_details?: Json | null;
        }[];
      };
      submit_review: {
        Args: {
          p_name: string;
          p_text: string;
          p_lang: string;
          p_service?: string | null;
          p_place?: string | null;
          p_email?: string | null;
          p_reference?: string | null;
          p_consent?: boolean;
          p_social_network?: string | null;
          p_social_handle?: string | null;
          p_social_public?: boolean;
        };
        Returns: boolean;
      };
      approved_reviews: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          name: string;
          text: string;
          lang: "en" | "hi" | "mr";
          service_slug: string | null;
          place: string | null;
          highlights: string[];
          booked: boolean;
          /** Only when the reviewer agreed to show it. */
          social_network: ReviewRow["social_network"];
          social_handle: string | null;
        }[];
      };
      published_content: { Args: Record<string, never>; Returns: { key: string; content: Json; published_at: string | null }[] };
      my_verified_email: { Args: Record<string, never>; Returns: string | null };
      my_marketing: { Args: Record<string, never>; Returns: boolean | null };
      set_my_marketing: { Args: { p_subscribed: boolean }; Returns: boolean };
      set_subscription: { Args: { p_email: string; p_subscribed: boolean }; Returns: boolean };
      set_loyalty: { Args: { p_email: string; p_loyal: boolean | null }; Returns: boolean | null };
      set_client_badge: { Args: { p_email: string; p_kind: BadgeKind; p_granted: boolean | null }; Returns: boolean | null };
      my_badge_tags: { Args: Record<string, never>; Returns: { name: Json; color: BadgeColor }[] };
      my_badge_overrides: { Args: Record<string, never>; Returns: { kind: BadgeKind; granted: boolean }[] };
      subscription_lines: { Args: { p_ids: string[] }; Returns: SubscriptionLineRow[] };
      subscription_amounts: { Args: { p_ids: string[] }; Returns: { id: string; amount_paise: number }[] };
      adjust_subscription_credits: { Args: { p_id: string; p_line: string; p_credits: number; p_note: string }; Returns: undefined };
      extend_subscription: { Args: { p_id: string; p_ends_at: string; p_note: string }; Returns: undefined };
      cancel_subscription: { Args: { p_id: string; p_note: string }; Returns: undefined };
      subscription_direct_payments: { Args: { p_ids: string[] }; Returns: { id: string; paid_via: DirectPaymentMethod | null; paid_reference: string | null }[] };
      set_subscription_direct_payment: { Args: { p_id: string; p_method: DirectPaymentMethod | null; p_reference: string | null }; Returns: undefined };
      // Insights (20261218090000_insights.sql; Payments since 20261229090000_insights_payments.sql): each answers one tab as JSON (src/types/insights.ts).
      insights_clients: { Args: InsightsArgs; Returns: Json };
      insights_plans: { Args: InsightsArgs; Returns: Json };
      insights_payments: { Args: InsightsArgs; Returns: Json };
      insights_payment_problems: { Args: { p_from: string; p_to: string; p_outcome: string; p_limit: number; p_offset: number }; Returns: Json };
      // Insights tracking (20261220090000_insights_tracking.sql): the money ledger's rows (owners), a WhatsApp chat noted, a WhatsApp ref looked up.
      insights_ledger: { Args: { p_from: string; p_to: string; p_kind?: string; p_limit?: number; p_offset?: number }; Returns: Json };
      note_payment_whatsapp: { Args: { p_booking: string | null; p_order: string | null }; Returns: string };
      // Insights' Command centre (20261225090000_insights_command_centre.sql): Pulse, Needs attention, the lists behind the numbers, the money goal (owners).
      insights_pulse: { Args: InsightsArgs; Returns: Json };
      insights_attention: { Args: Record<string, never>; Returns: Json };
      insights_rows: { Args: { p_list: string; p_from: string; p_to: string; p_limit?: number; p_offset?: number }; Returns: Json };
      set_money_goal: { Args: { p_paise: number | null }; Returns: number | null };
      // Insights' Website tab extras (20261231090000_insights_offers_plans.sql): reviews and saved kundlis.
      insights_website_extras: { Args: { p_from: string; p_to: string }; Returns: Json };
      // Insights' Clients (20261230090000_insights_clients.sql): the clients behind a stage, a badge or a month.
      insights_client_rows: {
        Args: { p_list: string; p_from: string; p_to: string; p_month?: string | null; p_limit?: number; p_offset?: number };
        Returns: Json;
      };
      // Insights' Journey (20261226090000_insights_journey.sql): the path, the Flow, and the visits behind them.
      insights_journey: {
        Args: { p_from: string; p_to: string; p_prev_from: string; p_prev_to: string; p_source?: string | null; p_device?: string | null };
        Returns: Json;
      };
      insights_visit_rows: {
        Args: { p_from: string; p_to: string; p_step?: string | null; p_outcome?: string | null; p_source?: string | null; p_device?: string | null; p_limit?: number; p_offset?: number };
        Returns: Json;
      };
      // Insights Step 3.2 (20270102090000_insights_tools_people.sql): the Free tools card and its follow-up list, a person's journey, the latest people.
      insights_tools: { Args: { p_from: string; p_to: string; p_prev_from?: string | null; p_prev_to?: string | null }; Returns: Json };
      insights_tool_people: { Args: { p_from: string; p_to: string; p_limit?: number; p_offset?: number }; Returns: Json };
      insights_person: { Args: { p_visit?: string | null; p_email?: string | null }; Returns: Json };
      // 20270103090000_insights_tool_visits.sql: the visits behind one tool's step.
      insights_tool_visits: { Args: { p_from: string; p_to: string; p_tool: string; p_step: string; p_limit?: number; p_offset?: number }; Returns: Json };
      insights_recent_visitors: {
        Args: { p_from: string; p_to: string; p_source?: string | null; p_device?: string | null; p_limit?: number; p_offset?: number; p_signed?: boolean; p_search?: string | null };
        Returns: Json;
      };
      // Live now (20270104090000_live_now.sql): who's on the website now, and how many (the menu's badge).
      insights_live: { Args: Record<string, never>; Returns: Json };
      insights_live_count: { Args: Record<string, never>; Returns: number };
      // Insights' Revenue (owners) and Consultations (20261228090000_insights_revenue_consultations.sql).
      insights_revenue: { Args: InsightsArgs; Returns: Json };
      insights_consultations: { Args: InsightsArgs; Returns: Json };
      // Insights' Website (20261227090000_insights_website.sql): where visits and bookings came from, and the visits or bookings behind a row.
      insights_sources: { Args: InsightsArgs; Returns: Json };
      insights_origin_rows: {
        Args: {
          p_list: string;
          p_from: string;
          p_to: string;
          p_medium?: string | null;
          p_source?: string | null;
          p_campaign?: string | null;
          p_content?: string | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Json;
      };
      website_ref: { Args: { p_ref: string }; Returns: Json };
      // Marketing links (20261222090000_marketing_links.sql): the page's cards and one link's story (src/types/marketing.ts); null days: ever.
      marketing_overview: { Args: { p_days: number | null }; Returns: Json };
      marketing_link_story: { Args: { p_link: string; p_days: number | null }; Returns: Json };
      /** The website: links the signed-in client's visit to their account (false for staff, or when it isn't linked). */
      link_visit: { Args: { p_visit: string }; Returns: boolean };
      /** Owners and the team: a client's latest visits made while signed in (`ClientVisit[]`). */
      client_visits: { Args: { p_email: string }; Returns: Json };
      /** "used": signed in at least once; "ready": made by the team, never signed in; null: no account. */
      client_account: { Args: { p_email: string }; Returns: "used" | "ready" | null };
      dashboard_subscriptions: {
        Args: { p_tab?: string; p_query?: string | null; p_limit?: number; p_offset?: number };
        Returns: (Pick<ClientSubscriptionRow, "id" | "email" | "contact_name" | "kind" | "starts_at" | "ends_at" | "status" | "source" | "paid_by" | "created_at"> & { plan_name: string; total: number })[];
      };
      dashboard_credit_links: {
        Args: { p_email: string };
        Returns: {
          id: string;
          email: string;
          contact_name: string;
          contact_phone: string;
          locale: string;
          snapshot: unknown;
          starts_at: string;
          ends_at: string;
          amount_paise: number;
          pay_by: string;
          state: "waiting" | "expired" | "cancelled";
          created_at: string;
          made_by_name: string | null;
        }[];
      };
      dashboard_subscription_counts: { Args: Record<string, never>; Returns: { active: number; ending: number; ended: number }[] };
      dashboard_reviews: {
        Args: { p_tab?: string; p_query?: string | null; p_limit?: number; p_offset?: number };
        Returns: (Omit<ReviewRow, "highlight" | "updated_by"> & { total: number })[];
      };
      dashboard_review_counts: { Args: Record<string, never>; Returns: { pending: number; approved: number; hidden: number }[] };
      move_approved_review: { Args: { p_id: string; p_by: number }; Returns: boolean };
      offer_usage_for: { Args: { p_ids: string[] }; Returns: { offer_id: string; uses: number; discount_paise: number; paid_paise: number }[] };
      dashboard_offers: {
        Args: { p_tab?: string; p_query?: string | null; p_limit?: number; p_offset?: number };
        Returns: (OfferRow & { uses: number; discount_paise: number; paid_paise: number; total: number })[];
      };
      dashboard_offer_counts: { Args: Record<string, never>; Returns: { live: number; scheduled: number; ended: number }[] };
      dashboard_campaigns: {
        Args: { p_status?: string; p_query?: string | null; p_limit?: number; p_offset?: number };
        Returns: (Omit<EmailCampaignRow, "created_by" | "updated_by" | "body" | "attachments"> & { total: number })[];
      };
      dashboard_campaign_counts: { Args: Record<string, never>; Returns: { total: number; draft: number; scheduled: number; sent: number; cancelled: number }[] };
      my_bookings_summary: {
        Args: Record<string, never>;
        Returns: {
          upcoming: number;
          completed: number;
          past: number;
          total: number;
          held_sessions: number;
          first_held_at: string | null;
          spotlight_id: string | null;
          latest_id: string | null;
          latest_notes_id: string | null;
        }[];
      };
      my_bookings_page: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number; p_exclude_id?: string | null };
        Returns: (Pick<
          BookingRow,
          | "id"
          | "reference"
          | "service_slug"
          | "starts_at"
          | "ends_at"
          | "status"
          | "meet_url"
          | "confirm_by"
          | "paid_by"
          | "plan_label"
          | "made_by"
          | "hold_expires_at"
          | "offer_label"
          | "combo"
        > & { total: number })[];
      };
    };
    Enums: { booking_status: BookingStatus; payment_status: PaymentStatus };
    CompositeTypes: { [_ in never]: never };
  };
};
