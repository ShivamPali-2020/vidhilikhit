import { lineBalance } from "@/lib/subscriptions/credits";
import { cleanPlanLines, cleanPlanWords, cleanSnapshot, cleanValidity, PLAN_LIMITS } from "@/lib/subscriptions/plans";
import { getSupabase } from "@/lib/supabase/client";
import { loadRefunds } from "./dashboard-data";
import type { ClientSubscription, CreditLink, DashboardRefund, DirectPaymentDetails, DirectPaymentMethod, Json, PlanLine, PlanValidity, PlanWords, SubscriptionEvent, SubscriptionPlan } from "@/types";

/**
 * Plans and clients' subscriptions in the dashboard (docs/subscriptions/SKILL.md),
 * straight to Supabase under row-level security: plans are the owners';
 * subscriptions the whole team reads (amounts: owners only, through
 * `subscription_amounts()`), and changes go through the database's checked
 * functions (credits, validity, cancelling). Assigning a plan goes through
 * the backend (it emails the client). Every function throws on an error.
 */

type PlanRow = {
  id: string;
  name: Json;
  description: Json | null;
  ribbon: Json | null;
  price_paise: number;
  worth_paise: number | null;
  validity_count: number;
  validity_unit: string;
  lines: Json;
  shown: boolean;
  active: boolean;
  position: number;
  archived_at: string | null;
  created_at: string;
};

const PLAN_COLUMNS = "id, name, description, ribbon, price_paise, worth_paise, validity_count, validity_unit, lines, shown, active, position, archived_at, created_at";

const planFrom = (row: PlanRow): SubscriptionPlan => ({
  id: row.id,
  name: cleanPlanWords(row.name, PLAN_LIMITS.name) ?? { en: "" },
  description: cleanPlanWords(row.description, PLAN_LIMITS.description),
  ribbon: cleanPlanWords(row.ribbon, PLAN_LIMITS.ribbon),
  pricePaise: row.price_paise,
  worthPaise: typeof row.worth_paise === "number" ? row.worth_paise : null,
  validity: cleanValidity({ count: row.validity_count, unit: row.validity_unit }) ?? { count: 6, unit: "months" },
  lines: cleanPlanLines(row.lines),
  shown: row.shown,
  active: row.active,
  position: row.position,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
});

/** Every plan, archived ones last (owners only; the team gets none). */
export const loadPlans = async (): Promise<SubscriptionPlan[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("subscription_plans").select(PLAN_COLUMNS).order("position").order("created_at");
  if (error) throw error;
  return ((data ?? []) as PlanRow[]).map(planFrom).sort((a, b) => Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt)));
};

/** One plan, or null. */
export const loadPlan = async (id: string): Promise<SubscriptionPlan | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("subscription_plans").select(PLAN_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? planFrom(data as PlanRow) : null;
};

/** What the plan editor saves. */
export type PlanFields = {
  name: PlanWords;
  description: PlanWords | null;
  ribbon: PlanWords | null;
  pricePaise: number;
  worthPaise: number | null;
  validity: PlanValidity;
  lines: PlanLine[];
  shown: boolean;
  active: boolean;
};

const planRow = (fields: PlanFields) => ({
  name: fields.name,
  description: fields.description,
  ribbon: fields.ribbon,
  price_paise: fields.pricePaise,
  worth_paise: fields.worthPaise,
  validity_count: fields.validity.count,
  validity_unit: fields.validity.unit,
  lines: fields.lines,
  shown: fields.shown,
  active: fields.active,
});

/** Saves a plan (a new one when `id` is null); returns it. Clients who have it keep theirs as it was. */
export const savePlan = async (id: string | null, fields: PlanFields): Promise<SubscriptionPlan> => {
  const supabase = await getSupabase();
  const query = id ? supabase.from("subscription_plans").update(planRow(fields)).eq("id", id) : supabase.from("subscription_plans").insert(planRow(fields));
  const { data, error } = await query.select(PLAN_COLUMNS).single();
  if (error) throw error;
  return planFrom(data as PlanRow);
};

/** Archives a plan (no new clients; those who have it keep it), or brings it back. */
export const archivePlan = async (id: string, archived: boolean): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("subscription_plans").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) throw error;
};

/** Removes a plan nobody has ever had (one that was given keeps its record: archive it instead). */
export const deletePlan = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("subscription_plans").delete().eq("id", id);
  if (error) throw error;
};

type SubscriptionRow = {
  id: string;
  email: string;
  contact_name: string;
  locale: string;
  plan_id: string | null;
  kind: "plan" | "credits";
  snapshot: Json;
  starts_at: string;
  ends_at: string;
  status: "active" | "cancelled";
  source: "purchased" | "assigned";
  paid_by: "online" | "outside" | "free";
  note: string | null;
  created_at: string;
};

const SUBSCRIPTION_COLUMNS = "id, email, contact_name, locale, plan_id, kind, snapshot, starts_at, ends_at, status, source, paid_by, note, created_at";

type LineRow = { subscription_id: string; line_id: string; services: unknown; credits: number; adjusted: number; waiting: number; used: number };

/** Rows with their credits now, and (owners) what they cost. */
const withLines = async (rows: SubscriptionRow[], amounts = true): Promise<ClientSubscription[]> => {
  if (rows.length === 0) return [];
  const supabase = await getSupabase();
  const ids = rows.map((row) => row.id);
  const [lines, money] = await Promise.all([
    supabase.rpc("subscription_lines", { p_ids: ids }),
    amounts ? supabase.rpc("subscription_amounts", { p_ids: ids }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (lines.error) throw lines.error;
  const priced = new Map(((money.data ?? []) as { id: string; amount_paise: number }[]).map((row) => [row.id, row.amount_paise]));
  return rows.flatMap((row): ClientSubscription[] => {
    const plan = cleanSnapshot(row.snapshot);
    if (!plan) return [];
    return [
      {
        id: row.id,
        email: row.email,
        contactName: row.contact_name,
        locale: row.locale === "hi" || row.locale === "mr" ? row.locale : "en",
        planId: row.plan_id,
        kind: row.kind === "credits" ? "credits" : "plan",
        plan,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        status: row.status,
        source: row.source,
        paidBy: row.paid_by,
        amountPaise: priced.get(row.id) ?? null,
        note: row.note,
        createdAt: row.created_at,
        lines: ((lines.data ?? []) as LineRow[]).filter((line) => line.subscription_id === row.id).map(lineBalance),
      },
    ];
  });
};

/** A client's subscriptions (every one, newest first) with their credits. */
export const loadClientSubscriptions = async (email: string): Promise<ClientSubscription[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("client_subscriptions").select(SUBSCRIPTION_COLUMNS).eq("email", email.toLowerCase()).order("created_at", { ascending: false });
  if (error) throw error;
  return withLines((data ?? []) as SubscriptionRow[]);
};

/**
 * A client's payment links for credits not paid yet, or ended in the last 14
 * days (owners only: the team gets none). Paid ones are their credit packs.
 */
export const loadCreditLinks = async (email: string): Promise<CreditLink[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_credit_links", { p_email: email });
  if (error) throw error;
  return (data ?? []).flatMap((row) => {
    const plan = cleanSnapshot(row.snapshot);
    if (!plan) return [];
    return [
      {
        id: row.id,
        email: row.email,
        contactName: row.contact_name,
        contactPhone: row.contact_phone,
        locale: row.locale === "hi" || row.locale === "mr" ? row.locale : "en",
        plan,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        amountPaise: row.amount_paise,
        payBy: row.pay_by,
        state: row.state,
        createdAt: row.created_at,
        madeByName: row.made_by_name,
      } satisfies CreditLink,
    ];
  });
};

/**
 * One subscription with its credits, the team's changes and the bookings that
 * used it; null when there's none. `directPayment`: how a plan paid directly
 * was paid and its reference, for owners (null otherwise).
 */
export const loadSubscription = async (
  id: string,
): Promise<{
  subscription: ClientSubscription;
  events: SubscriptionEvent[];
  bookings: { id: string; reference: string; serviceSlug: string; startsAt: string; status: string; lineId: string }[];
  directPayment: DirectPaymentDetails | null;
  /** Its refunds (owners; none for team members). */
  refunds: DashboardRefund[];
} | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("client_subscriptions").select(SUBSCRIPTION_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [subscription] = await withLines([data as SubscriptionRow]);
  if (!subscription) return null;
  const [events, bookings, direct, refunds] = await Promise.all([
    supabase.from("subscription_events").select("id, kind, line_id, credits, from_ends_at, to_ends_at, note, by_name, created_at").eq("subscription_id", id).order("created_at"),
    supabase.from("bookings").select("id, reference, service_slug, starts_at, status, subscription_line").eq("subscription_id", id).order("starts_at", { ascending: false }),
    // Owners only: team members get nothing back.
    subscription.paidBy === "outside" ? supabase.rpc("subscription_direct_payments", { p_ids: [id] }) : Promise.resolve({ data: [], error: null }),
    // Owners only (row-level security): refunds sent by hand.
    loadRefunds("subscription_id", id),
  ]);
  if (events.error) throw events.error;
  if (bookings.error) throw bookings.error;
  if (direct.error) throw direct.error;
  const [paid] = direct.data ?? [];
  return {
    subscription,
    events: (
      (events.data ?? []) as { id: number; kind: SubscriptionEvent["kind"]; line_id: string | null; credits: number | null; from_ends_at: string | null; to_ends_at: string | null; note: string | null; by_name: string | null; created_at: string }[]
    ).map((row) => ({
      id: row.id,
      kind: row.kind,
      lineId: row.line_id,
      credits: row.credits,
      fromEndsAt: row.from_ends_at,
      toEndsAt: row.to_ends_at,
      note: row.note,
      byName: row.by_name,
      createdAt: row.created_at,
    })),
    bookings: ((bookings.data ?? []) as { id: string; reference: string; service_slug: string; starts_at: string; status: string; subscription_line: string }[]).map((row) => ({
      id: row.id,
      reference: row.reference,
      serviceSlug: row.service_slug,
      startsAt: row.starts_at,
      status: row.status,
      lineId: row.subscription_line,
    })),
    directPayment: paid ? { method: paid.paid_via, reference: paid.paid_reference } : null,
    refunds,
  };
};

/** The plan each of these clients has running now (soonest ending first), by email: for the Clients list's badges. */
export const loadRunningPlans = async (emails: readonly string[]): Promise<Map<string, { id: string; name: PlanWords; endsAt: string; credits: boolean }>> => {
  const result = new Map<string, { id: string; name: PlanWords; endsAt: string; credits: boolean }>();
  if (emails.length === 0) return result;
  const supabase = await getSupabase();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("client_subscriptions")
    .select("id, email, kind, snapshot, ends_at")
    .in("email", emails.map((email) => email.toLowerCase()))
    .eq("status", "active")
    .lte("starts_at", now)
    .gt("ends_at", now)
    .order("ends_at");
  if (error) throw error;
  for (const row of (data ?? []) as { id: string; email: string; kind: string; snapshot: Json; ends_at: string }[]) {
    const plan = cleanSnapshot(row.snapshot);
    if (plan && !result.has(row.email)) result.set(row.email, { id: row.id, name: plan.name, endsAt: row.ends_at, credits: row.kind === "credits" });
  }
  return result;
};

/** A row of the dashboard's subscriptions list (`dashboard_subscriptions()`). */
export type SubscriptionListRow = {
  id: string;
  email: string;
  contactName: string;
  planName: string;
  /** A plan, or a credit pack (the Credits mark). */
  kind: "plan" | "credits";
  startsAt: string;
  endsAt: string;
  status: "active" | "cancelled";
  source: "purchased" | "assigned";
  paidBy: "online" | "outside" | "free";
};

/** One page of subscriptions: active, ending within 30 days, or ended; a search looks through all. */
export const loadSubscriptionsPage = async (
  tab: "active" | "ending" | "ended",
  query: string,
  limit: number,
  offset: number,
): Promise<{ rows: SubscriptionListRow[]; total: number; counts: { active: number; ending: number; ended: number } }> => {
  const supabase = await getSupabase();
  const [page, counts] = await Promise.all([
    supabase.rpc("dashboard_subscriptions", { p_tab: tab, p_query: query.trim() || null, p_limit: limit, p_offset: offset }),
    supabase.rpc("dashboard_subscription_counts"),
  ]);
  if (page.error) throw page.error;
  if (counts.error) throw counts.error;
  const rows = (page.data ?? []) as {
    id: string;
    email: string;
    contact_name: string;
    plan_name: string;
    kind: "plan" | "credits";
    starts_at: string;
    ends_at: string;
    status: "active" | "cancelled";
    source: "purchased" | "assigned";
    paid_by: "online" | "outside" | "free";
    total: number;
  }[];
  const count = ((counts.data ?? []) as { active: number; ending: number; ended: number }[])[0] ?? { active: 0, ending: 0, ended: 0 };
  return {
    rows: rows.map((row) => ({
      id: row.id,
      email: row.email,
      contactName: row.contact_name,
      planName: row.plan_name,
      kind: row.kind === "credits" ? "credits" : "plan",
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      source: row.source,
      paidBy: row.paid_by,
    })),
    total: Number(rows[0]?.total ?? 0),
    counts: { active: Number(count.active), ending: Number(count.ending), ended: Number(count.ended) },
  };
};

/** Gives (+) or takes back (−) credits on a line, with why (the team and owners). */
export const adjustCredits = async (id: string, lineId: string, credits: number, note: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("adjust_subscription_credits", { p_id: id, p_line: lineId, p_credits: credits, p_note: note });
  if (error) throw error;
};

/** Moves the end (after the last day `endsAt`'s instant), with why. */
export const extendSubscription = async (id: string, endsAt: string, note: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("extend_subscription", { p_id: id, p_ends_at: endsAt, p_note: note });
  if (error) throw error;
};

/** Sets or corrects how a plan paid directly was paid and its reference (owners; "" for none). */
export const setSubscriptionDirectPayment = async (id: string, method: DirectPaymentMethod, reference: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_subscription_direct_payment", { p_id: id, p_method: method, p_reference: reference || null });
  if (error) throw error;
};

/** Ends a subscription now (owners). */
export const cancelSubscription = async (id: string, note: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("cancel_subscription", { p_id: id, p_note: note });
  if (error) throw error;
};
