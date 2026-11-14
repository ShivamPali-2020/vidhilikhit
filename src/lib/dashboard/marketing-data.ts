import { getSupabase } from "@/lib/supabase/client";
import { isLocale } from "@/config/i18n.config";
import type { AudienceSummary, Campaign, CampaignFile, CampaignKind, CampaignSend, ClientCampaign, ListPage, SendCounts, Subscriber } from "@/types";
import { removeCampaignStorage } from "./campaign-media";
import { PAGE_SIZE, totalOf } from "./paging";

/**
 * Email marketing's reads and writes for owners, straight to Supabase under
 * row-level security: subscribers (read; changed through `set_subscription()`)
 * and campaign drafts. Sending, scheduling and tests go through the backend
 * (`api.sendCampaign`…). Every function throws on an error.
 */

const CAMPAIGN_COLUMNS = "id, kind, subject, body, audience, chosen, tag_id, status, send_at, started_at, finished_at, recipients, sent, failed, unsubscribed, attachments, created_at, updated_at";

type CampaignRow = {
  id: string;
  kind: CampaignKind;
  subject: string;
  body: string;
  audience: Campaign["audience"];
  chosen: string[];
  tag_id: string | null;
  status: Campaign["status"];
  send_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  recipients: number;
  sent: number;
  failed: number;
  unsubscribed: number;
  attachments: CampaignFile[] | null;
  created_at: string;
  updated_at: string;
};

const campaignFrom = (row: CampaignRow): Campaign => ({
  id: row.id,
  kind: row.kind,
  subject: row.subject,
  body: row.body,
  audience: row.audience,
  chosen: row.chosen,
  tagId: row.tag_id,
  status: row.status,
  sendAt: row.send_at,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
  recipients: row.recipients,
  sent: row.sent,
  failed: row.failed,
  unsubscribed: row.unsubscribed,
  attachments: row.attachments ?? [],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Subscribers to show: everyone who answered, or those who said yes / no. */
export type AnswerFilter = "all" | "yes" | "no";

/**
 * A page of everyone who said yes (or later no), most recent change first
 * (`subscribers_page()`), searched by name or email, with how many match and
 * how many said yes and no in all. Rows the backend added for clients emailed
 * only because an owner picked them (`subscribed` null: never asked) are left
 * out, as if there were none.
 */
export const loadSubscribersPage = async (
  filters: { query?: string; answer?: AnswerFilter },
  offset = 0,
  limit = PAGE_SIZE,
): Promise<ListPage<Subscriber> & { yes: number; no: number }> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("subscribers_page", { p_query: filters.query?.trim() || null, p_answer: filters.answer ?? "all", p_limit: limit, p_offset: offset });
  if (error) throw error;
  const rows = data ?? [];
  return {
    rows: rows.map((row) => ({
      email: row.email,
      name: row.name,
      locale: isLocale(row.locale) ? row.locale : "en",
      subscribed: row.subscribed === true,
      changedBy: row.changed_by,
      changedAt: row.changed_at,
    })),
    total: totalOf(rows),
    yes: Number(rows[0]?.said_yes ?? 0),
    no: Number(rows[0]?.said_no ?? 0),
  };
};

/**
 * Who a draft's audience would reach now (`campaign_audience_summary()`, the
 * same rules the backend sends by): the counts, the first who get it, and
 * for everyone and Loyal, the first who were never asked.
 */
export const loadAudienceSummary = async (fields: Pick<Campaign, "audience" | "tagId" | "chosen">): Promise<AudienceSummary> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("campaign_audience_summary", {
    p_audience: fields.audience,
    p_tag_id: fields.audience === "tag" ? fields.tagId : null,
    p_chosen: fields.audience === "chosen" ? fields.chosen : [],
  });
  if (error) throw error;
  const value = (data ?? {}) as Partial<AudienceSummary>;
  return {
    group: Number(value.group ?? 0),
    getting: Number(value.getting ?? 0),
    yes: Number(value.yes ?? 0),
    notAsked: Number(value.notAsked ?? 0),
    saidNo: Number(value.saidNo ?? 0),
    preview: value.preview ?? [],
    unasked: value.unasked ?? [],
  };
};

/** One email's subscription, or null when they never said yes or no. */
export const loadSubscriber = async (email: string): Promise<Subscriber | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("email_subscribers")
    .select("email, name, locale, subscribed, changed_by, changed_at")
    .eq("email", email.toLowerCase())
    .not("subscribed", "is", null)
    .maybeSingle();
  if (error) throw error;
  return data ? { email: data.email, name: data.name, locale: data.locale, subscribed: data.subscribed === true, changedBy: data.changed_by, changedAt: data.changed_at } : null;
};

/** An owner subscribes a client who agreed another way, or unsubscribes one. */
export const setSubscription = async (email: string, subscribed: boolean): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_subscription", { p_email: email, p_subscribed: subscribed });
  if (error) throw error;
};

/** Campaign status filter on the dashboard list ("scheduled" includes actively sending). */
export type CampaignStatusFilter = "all" | "draft" | "scheduled" | "sent" | "cancelled";

/** Per-status campaign counts from the database. */
export type CampaignCounts = Record<CampaignStatusFilter, number>;

/** A list row carries everything the list shows, minus the heavy `body`/`attachments` (loaded with `loadCampaign()` when a campaign is opened). */
type CampaignListRow = Omit<CampaignRow, "body" | "attachments"> & { total: number };

/** List rows have no `body`/`attachments`; fill the `Campaign` shape with empty defaults so the list and editor still share one type. */
const campaignListFrom = (row: CampaignListRow): Campaign => campaignFrom({ ...row, body: "", attachments: [] });

/** One page of campaigns, newest first, with server-side search, status filter and counts. */
export const loadCampaignsPage = async (
  status: CampaignStatusFilter = "all",
  query = "",
  offset = 0,
  limit = PAGE_SIZE,
): Promise<ListPage<Campaign> & { counts: CampaignCounts }> => {
  const supabase = await getSupabase();
  const [{ data, error }, countsResult] = await Promise.all([
    supabase.rpc("dashboard_campaigns", { p_status: status, p_query: query.trim() || null, p_limit: limit, p_offset: offset }),
    supabase.rpc("dashboard_campaign_counts"),
  ]);
  if (error) throw error;
  if (countsResult.error) throw countsResult.error;
  const rows = (data ?? []) as CampaignListRow[];
  const rawCounts = countsResult.data?.[0];
  return {
    rows: rows.map(campaignListFrom),
    total: totalOf(rows),
    counts: {
      all: Number(rawCounts?.total ?? 0),
      draft: Number(rawCounts?.draft ?? 0),
      scheduled: Number(rawCounts?.scheduled ?? 0),
      sent: Number(rawCounts?.sent ?? 0),
      cancelled: Number(rawCounts?.cancelled ?? 0),
    },
  };
};

const SEND_COLUMNS = "campaign_id, email, status, error, sent_at, name, locale, picked";

type SendRow = {
  campaign_id: string;
  email: string;
  status: CampaignSend["status"];
  error: string | null;
  sent_at: string | null;
  name: string | null;
  locale: string | null;
  picked: boolean | null;
};

const sendFrom = (row: SendRow): CampaignSend => ({
  campaignId: row.campaign_id,
  email: row.email,
  status: row.status,
  error: row.error,
  sentAt: row.sent_at,
  name: row.name?.trim() || null,
  locale: row.locale && isLocale(row.locale) ? row.locale : null,
  picked: row.picked === true,
});

/** A campaign's recipients to show: all, or where they stand ("waiting": not sent yet). */
export type SendFilter = "all" | "sent" | "failed" | "skipped" | "waiting";

/**
 * A page of who a campaign went to (or is going to), in the order they went
 * (`campaign_sends_page()`), searched by name or email, with how many match.
 * Kept from November 2026; earlier campaigns' lists were cleared.
 */
export const loadCampaignSendsPage = async (campaignId: string, filters: { status?: SendFilter; query?: string }, offset = 0, limit = PAGE_SIZE): Promise<ListPage<CampaignSend>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("campaign_sends_page", {
    p_campaign: campaignId,
    p_status: filters.status && filters.status !== "all" ? filters.status : null,
    p_query: filters.query?.trim() || null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  const rows = data ?? [];
  return { rows: (rows as SendRow[]).map(sendFrom), total: totalOf(rows) };
};

/** How many of a campaign's recipients stand where. */
export const loadCampaignSendCounts = async (campaignId: string): Promise<SendCounts> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("campaign_send_counts", { p_campaign: campaignId });
  if (error) throw error;
  const row = data?.[0];
  return {
    queued: Number(row?.queued ?? 0),
    sending: Number(row?.sending ?? 0),
    sent: Number(row?.sent ?? 0),
    failed: Number(row?.failed ?? 0),
    skipped: Number(row?.skipped ?? 0),
    total: Number(row?.total ?? 0),
  };
};

/** The campaigns one client got (or was due to), newest first. */
export const loadClientCampaigns = async (email: string): Promise<ClientCampaign[]> => {
  const supabase = await getSupabase();
  const sends = await supabase.from("email_campaign_sends").select(SEND_COLUMNS).eq("email", email.toLowerCase()).limit(200);
  if (sends.error) throw sends.error;
  const rows = (sends.data as SendRow[]).map(sendFrom);
  if (rows.length === 0) return [];
  const campaigns = await supabase.from("email_campaigns").select("id, kind, subject, status, started_at, finished_at").in("id", [...new Set(rows.map((row) => row.campaignId))]);
  if (campaigns.error) throw campaigns.error;
  const byId = new Map(
    (campaigns.data ?? []).map((row) => [row.id, { id: row.id, kind: row.kind as CampaignKind, subject: row.subject, status: row.status, startedAt: row.started_at, finishedAt: row.finished_at }]),
  );
  return rows
    .flatMap((send) => {
      const campaign = byId.get(send.campaignId);
      return campaign ? [{ send, campaign }] : [];
    })
    .sort((a, b) => (b.send.sentAt ?? b.campaign.startedAt ?? "").localeCompare(a.send.sentAt ?? a.campaign.startedAt ?? ""));
};

/** One campaign, or null. */
export const loadCampaign = async (id: string): Promise<Campaign | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("email_campaigns").select(CAMPAIGN_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? campaignFrom(data as CampaignRow) : null;
};

export type CampaignFields = Pick<Campaign, "kind" | "subject" | "body" | "audience" | "chosen" | "tagId">;

/** The fields as the table names them. */
const rowOf = ({ tagId, ...fields }: Partial<CampaignFields>) => ({ ...fields, ...(tagId === undefined ? {} : { tag_id: tagId }) });

/** A new draft; returns its id. */
export const createCampaign = async (fields: Partial<CampaignFields>): Promise<string> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("email_campaigns").insert(rowOf(fields)).select("id").single();
  if (error) throw error;
  return data.id;
};

/** Saves a draft's words and audience (a campaign already scheduled or sent can't change). */
export const saveCampaign = async (id: string, fields: CampaignFields): Promise<Campaign> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("email_campaigns").update(rowOf(fields)).eq("id", id).select(CAMPAIGN_COLUMNS).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This campaign can't be changed any more.");
  return campaignFrom(data as CampaignRow);
};

/** Saves the list of a draft's attached files (the files themselves are uploaded first, `campaign-media.ts`). */
export const saveCampaignFiles = async (id: string, attachments: CampaignFile[]): Promise<void> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("email_campaigns").update({ attachments }).eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This campaign can't be changed any more.");
};

/**
 * Removes a draft (or a stopped campaign that emailed nobody), with its
 * pictures and files. Storage is tidied after; the sweep finishes anything
 * left.
 */
export const deleteCampaign = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("email_campaigns").delete().eq("id", id);
  if (error) throw error;
  await removeCampaignStorage(id).catch(() => undefined);
};
