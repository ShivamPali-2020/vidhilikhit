import { getSupabase } from "@/lib/supabase/client";
import { isLocale } from "@/config/i18n.config";
import type { Campaign, CampaignFile, CampaignKind, CampaignSend, ClientCampaign, Subscriber } from "@/types";
import { removeCampaignStorage } from "./campaign-media";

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

/**
 * Everyone who said yes (or later no), most recent change first. Rows the
 * backend added for clients emailed only because an owner picked them
 * (`subscribed` null: never asked) are left out, as if there were none.
 */
export const loadSubscribers = async (): Promise<Subscriber[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("email_subscribers")
    .select("email, name, locale, subscribed, changed_by, changed_at")
    .not("subscribed", "is", null)
    .order("changed_at", { ascending: false })
    .limit(5000);
  if (error) throw error;
  return data.map((row) => ({ email: row.email, name: row.name, locale: row.locale, subscribed: row.subscribed === true, changedBy: row.changed_by, changedAt: row.changed_at }));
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

/** Every campaign, newest first. */
export const loadCampaigns = async (): Promise<Campaign[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("email_campaigns").select(CAMPAIGN_COLUMNS).order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  return (data as CampaignRow[]).map(campaignFrom);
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

/** Who a campaign went to (or is going to), in the order they went. Kept from November 2026; earlier campaigns' lists were cleared. */
export const loadCampaignSends = async (campaignId: string): Promise<CampaignSend[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("email_campaign_sends").select(SEND_COLUMNS).eq("campaign_id", campaignId).limit(5000);
  if (error) throw error;
  return (data as SendRow[]).map(sendFrom).sort((a, b) => (a.sentAt ?? "\uffff").localeCompare(b.sentAt ?? "\uffff") || a.email.localeCompare(b.email));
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
