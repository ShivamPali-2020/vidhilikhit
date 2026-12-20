import { getSupabase } from "@/lib/supabase/client";
import type { InsightsRange } from "@/lib/insights/periods";
import type {
  AttentionInsights,
  BookingRowItem,
  ClientList,
  ClientRowItem,
  FreeToolKey,
  InsightsData,
  InsightsTab,
  JourneyFilter,
  JourneyInsights,
  LiveInsights,
  OriginFilter,
  PaymentProblemFilter,
  PersonJourney,
  PersonKey,
  PaymentProblemsPage,
  PulseInsights,
  RecentVisitorFilter,
  RecentVisitorRowItem,
  RowsList,
  RowsPage,
  SourcesInsights,
  ToolPersonRowItem,
  ToolsInsights,
  ToolDrillStep,
  VisitFilter,
  VisitRowItem,
  WebsiteExtras,
  WebsiteRefVisit,
} from "@/types";

/**
 * Insights' reads (docs/dashboard/SKILL.md → Insights): one database call per
 * tab, which adds everything up and returns a few kilobytes, never the rows.
 * The functions check who's asking: the team gets no money, and Revenue refuses
 * them.
 */
export const loadInsights = async <T extends Exclude<InsightsTab, "journey" | "website">>(tab: T, range: InsightsRange): Promise<InsightsData[T]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc(`insights_${tab}`, {
    p_from: range.from,
    p_to: range.to,
    p_prev_from: range.prevFrom,
    p_prev_to: range.prevTo,
    p_unit: range.unit,
  });
  if (error) throw error;
  return data as unknown as InsightsData[T];
};

/** One page of who had trouble paying in a period, newest first, each with every try. */
export const loadPaymentProblems = async (range: InsightsRange, outcome: PaymentProblemFilter, limit: number, offset: number): Promise<PaymentProblemsPage> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_payment_problems", { p_from: range.from, p_to: range.to, p_outcome: outcome, p_limit: limit, p_offset: offset });
  if (error) throw error;
  return data as unknown as PaymentProblemsPage;
};

/** A WhatsApp chat opened from Payment problems, noted with who opened it; returns when. */
export const noteWhatsAppReminder = async (target: { bookingId: string | null; orderId: string | null }): Promise<string> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("note_payment_whatsapp", { p_booking: target.bookingId, p_order: target.orderId });
  if (error) throw error;
  return data as unknown as string;
};

/** The website visit behind a WhatsApp ref (New booking), or null when none had it in the last 90 days. */
export const lookUpWebsiteRef = async (ref: string): Promise<WebsiteRefVisit | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("website_ref", { p_ref: ref });
  if (error) throw error;
  return (data as unknown as WebsiteRefVisit | null) ?? null;
};

/** Pulse for a period: the headline numbers and the period before, trend lines, the team's tests, On pace for (owners, this month), best-ever badges. */
export const loadPulse = async (range: InsightsRange): Promise<PulseInsights> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_pulse", { p_from: range.from, p_to: range.to, p_prev_from: range.prevFrom, p_prev_to: range.prevTo, p_unit: range.unit });
  if (error) throw error;
  return data as unknown as PulseInsights;
};

/** What needs a look now (any period): to-dos and warnings. */
export const loadAttention = async (): Promise<AttentionInsights> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_attention");
  if (error) throw error;
  return data as unknown as AttentionInsights;
};

/** The rows behind a number, newest first (`limit` up to 2,000 for Download CSV). Money only for owners. */
export const loadRows = async <T>(list: RowsList, range: Pick<InsightsRange, "from" | "to">, limit = 50, offset = 0): Promise<RowsPage<T>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_rows", { p_list: list, p_from: range.from, p_to: range.to, p_limit: limit, p_offset: offset });
  if (error) throw error;
  return data as unknown as RowsPage<T>;
};

/** Sets (or with null, clears) the monthly money goal from this month on (owners). */
export const saveMoneyGoal = async (paise: number | null): Promise<number | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("set_money_goal", { p_paise: paise });
  if (error) throw error;
  return data ?? null;
};

/** The Journey for a period, narrowed by a source and a device: the path (and the period before), chats and tools, the Flow, the interested count. */
export const loadJourney = async (range: InsightsRange, filter: JourneyFilter): Promise<JourneyInsights> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_journey", {
    p_from: range.from,
    p_to: range.to,
    p_prev_from: range.prevFrom,
    p_prev_to: range.prevTo,
    p_source: filter.source,
    p_device: filter.device,
  });
  if (error) throw error;
  return data as unknown as JourneyInsights;
};

/** The visits behind a step of the path, an outcome of the Flow, a source or a device, newest first. */
export const loadVisitRows = async (range: Pick<InsightsRange, "from" | "to">, filter: VisitFilter, limit = 50, offset = 0): Promise<RowsPage<VisitRowItem>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_visit_rows", {
    p_from: range.from,
    p_to: range.to,
    p_step: filter.step,
    p_outcome: filter.outcome,
    p_source: filter.source,
    p_device: filter.device,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as unknown as RowsPage<VisitRowItem>;
};

/** The Website tab for a period: every channel → source → campaign → content with visits, chats, bookings and money, campaigns, visitors over time, pages, devices, languages, cities. */
export const loadSources = async (range: InsightsRange): Promise<SourcesInsights> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_sources", { p_from: range.from, p_to: range.to, p_prev_from: range.prevFrom, p_prev_to: range.prevTo, p_unit: range.unit });
  if (error) throw error;
  return data as unknown as SourcesInsights;
};

/** The visits or the bookings behind a Website row (null: any; '': none), newest first. */
export const loadOriginRows = async (range: Pick<InsightsRange, "from" | "to">, filter: OriginFilter, limit = 50, offset = 0): Promise<RowsPage<VisitRowItem | BookingRowItem>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_origin_rows", {
    p_list: filter.list,
    p_from: range.from,
    p_to: range.to,
    p_medium: filter.medium,
    p_source: filter.source,
    p_campaign: filter.campaign,
    p_content: filter.content,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as unknown as RowsPage<VisitRowItem | BookingRowItem>;
};

/** The clients behind a stage, a badge or a month's new clients (`month`: its first day), for a period. */
export const loadClientRows = async (
  range: Pick<InsightsRange, "from" | "to">,
  filter: { list: ClientList; month?: string },
  limit = 50,
  offset = 0,
): Promise<RowsPage<ClientRowItem>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_client_rows", {
    p_list: filter.list,
    p_from: range.from,
    p_to: range.to,
    p_month: filter.month ?? null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as unknown as RowsPage<ClientRowItem>;
};

/** The Website tab's reviews and saved kundlis for a period. */
export const loadWebsiteExtras = async (range: Pick<InsightsRange, "from" | "to">): Promise<WebsiteExtras> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_website_extras", { p_from: range.from, p_to: range.to });
  if (error) throw error;
  return data as unknown as WebsiteExtras;
};

/** The Free tools card for a period and the period before (Insights → Website). */
export const loadTools = async (range: InsightsRange): Promise<ToolsInsights> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_tools", { p_from: range.from, p_to: range.to, p_prev_from: range.prevFrom, p_prev_to: range.prevTo });
  if (error) throw error;
  return data as unknown as ToolsInsights;
};

/** Signed-in clients who used a free tool and haven't booked since: one page. */
export const loadToolPeople = async (range: Pick<InsightsRange, "from" | "to">, limit = 50, offset = 0): Promise<RowsPage<ToolPersonRowItem>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_tool_people", { p_from: range.from, p_to: range.to, p_limit: limit, p_offset: offset });
  if (error) throw error;
  return data as unknown as RowsPage<ToolPersonRowItem>;
};

/** The latest visitors in a stretch (each browser once, newest first), narrowed like the Journey tab, to signed-in clients or by a search: one page. */
export const loadRecentVisitors = async (range: Pick<InsightsRange, "from" | "to">, filter: RecentVisitorFilter, limit = 50, offset = 0): Promise<RowsPage<RecentVisitorRowItem>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_recent_visitors", {
    p_from: range.from,
    p_to: range.to,
    p_source: filter.source,
    p_device: filter.device,
    p_limit: limit,
    p_offset: offset,
    ...(filter.signed ? { p_signed: true } : {}),
    ...(filter.search?.trim() ? { p_search: filter.search.trim() } : {}),
  });
  if (error) throw error;
  return data as unknown as RowsPage<RecentVisitorRowItem>;
};

/** Everyone on the website now (Live now). */
export const loadLive = async (): Promise<LiveInsights> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_live");
  if (error) throw error;
  return data as unknown as LiveInsights;
};

/** How many people are on the website now (the menu's badge). */
export const loadLiveCount = async (): Promise<number> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_live_count");
  if (error) throw error;
  return Number(data) || 0;
};

/** The visits behind one free tool's step: one page. */
export const loadToolVisits = async (range: Pick<InsightsRange, "from" | "to">, tool: { tool: FreeToolKey; step: ToolDrillStep }, limit = 50, offset = 0): Promise<RowsPage<VisitRowItem>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_tool_visits", { p_from: range.from, p_to: range.to, p_tool: tool.tool, p_step: tool.step, p_limit: limit, p_offset: offset });
  if (error) throw error;
  return data as unknown as RowsPage<VisitRowItem>;
};

/** One person's journey: every visit kept, from a visit tapped or a client's email (null when there's none). */
export const loadPerson = async (key: PersonKey): Promise<PersonJourney | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("insights_person", "visit" in key ? { p_visit: key.visit } : { p_email: key.email });
  if (error) throw error;
  return data as unknown as PersonJourney | null;
};
