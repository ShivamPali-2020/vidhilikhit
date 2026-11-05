import { loyalEmails } from "../../../../src/lib/clients/loyalty.ts";
import type { CampaignActionResponse } from "../../../../src/types/api.ts";
import { bookingLocale, type BookingLocale } from "../emails/booking-emails.ts";
import { emailProvider, sendEmail } from "../emails/send.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import type { Db } from "../supabase.ts";
import { campaignEmail } from "./marketing-email.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** India is UTC+5:30 all year: the daily limit restarts at midnight there. */
const IST_OFFSET = 330 * MINUTE;
/** Emails per run (the sweep runs every 5 minutes), so one run stays well inside the function's time. */
const BATCH = 40;
/** A send claimed this long ago and never finished is marked failed, not sent again (it may have gone out). */
const STUCK_AFTER = 15 * MINUTE;
/** Recipients' rows are kept this long after a campaign finishes; its counts stay. */
const KEEP_SENDS = 90 * DAY;
/** Campaigns can be scheduled up to this far ahead. */
const MAX_AHEAD = 60 * DAY;
/** Emails per PostgREST `in.(…)` filter, so addresses stay short. */
const CHUNK = 100;

export type CampaignRow = {
  id: string;
  kind: string;
  subject: string;
  body: string;
  audience: "all" | "chosen" | "loyal" | "tag";
  chosen: string[];
  tag_id: string | null;
  status: CampaignActionResponse["status"];
  send_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  recipients: number;
  sent: number;
  failed: number;
  unsubscribed: number;
};

type SubscriberRow = { email: string; name: string; locale: string; subscribed: boolean; token: string };
type SendRow = { campaign_id: string; email: string; status: "queued" | "sending" | "sent" | "failed" | "skipped" };

/** Why a campaign action was refused; the routes turn it into an answer. */
export class CampaignProblem extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CampaignProblem";
  }
}

const q = encodeURIComponent;
const iso = (ms: number) => new Date(ms).toISOString();
const list = (values: readonly string[]) => q(values.map((value) => `"${value}"`).join(","));
const chunks = <T>(values: readonly T[]): T[][] => Array.from({ length: Math.ceil(values.length / CHUNK) }, (_, index) => values.slice(index * CHUNK, (index + 1) * CHUNK));

/**
 * Email marketing (docs/dashboard/SKILL.md → Campaigns): who said yes
 * (`email_subscribers`), campaigns sent now or at a set time, in batches by
 * the 5-minute sweep within a daily limit, each email with an unsubscribe
 * link (and the one-click `List-Unsubscribe` header). A subscriber's yes is
 * checked again just before their email goes, so an unsubscribed client is
 * never emailed. Booking emails never come through here.
 */
export const createMarketing = (env: BackendEnv, fetcher: Fetch, db: Db, now: () => number = Date.now) => {
  const configured = emailProvider(env) !== null;

  const unsubscribePage = (locale: BookingLocale, token: string, campaign?: string) =>
    `${env.siteUrl}/${locale}/unsubscribe/?t=${token}${campaign ? `&c=${campaign}` : ""}`;
  /** Where mail apps' own "Unsubscribe" button posts (RFC 8058). */
  const oneClick = (token: string, campaign: string) => `${env.supabaseUrl}/functions/v1/api/marketing/unsubscribe?t=${token}&c=${campaign}`;

  const campaignById = async (id: string) => (await db.select<CampaignRow>(`email_campaigns?select=*&id=eq.${q(id)}`))[0] ?? null;

  /** The Loyal clients now (docs/dashboard/SKILL.md → Client types): 10 sessions held, or an owner's choice. */
  const loyal = async (): Promise<string[]> => {
    const bookings = await db.select<{ contact_email: string; status: string; ends_at: string }>("bookings?select=contact_email,status,ends_at&status=in.(completed,confirmed)");
    const overrides = await db.select<{ email: string; loyal: boolean }>("client_loyalty?select=email,loyal");
    return [
      ...loyalEmails(
        bookings.map((row) => ({ email: row.contact_email, status: row.status, endsAt: row.ends_at })),
        new Map(overrides.map((row) => [row.email, row.loyal])),
        now(),
      ),
    ];
  };

  /** Everyone a campaign is meant for, before checking who is subscribed (null: everyone subscribed). */
  const candidatesOf = async (campaign: CampaignRow): Promise<string[] | null> => {
    if (campaign.audience === "all") return null;
    if (campaign.audience === "loyal") return loyal();
    if (campaign.audience === "tag") {
      if (!campaign.tag_id) return [];
      return (await db.select<{ email: string }>(`client_tag_members?select=email&tag_id=eq.${q(campaign.tag_id)}`)).map((row) => row.email);
    }
    return campaign.chosen;
  };

  /** The subscribed emails a campaign goes to, worked out now (so it follows who is Loyal or tagged when it sends). */
  const audienceOf = async (campaign: CampaignRow): Promise<string[]> => {
    const candidates = await candidatesOf(campaign);
    if (candidates === null) return (await db.select<{ email: string }>("email_subscribers?select=email&subscribed=eq.true")).map((row) => row.email);
    const chosen = [...new Set(candidates.map((email) => email.trim().toLowerCase()))];
    const found: string[] = [];
    for (const part of chunks(chosen)) {
      found.push(...(await db.select<{ email: string }>(`email_subscribers?select=email&subscribed=eq.true&email=in.(${list(part)})`)).map((row) => row.email));
    }
    return found;
  };

  /** Sends that counted against today's limit (India's day). */
  const sentToday = async () => {
    const midnight = Math.floor((now() + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
    return (await db.select<{ email: string }>(`email_campaign_sends?select=email&status=eq.sent&sent_at=gt.${q(iso(midnight))}`)).length;
  };

  /** A campaign's counts from its recipients' rows; done when none is waiting. */
  const recount = async (campaign: CampaignRow) => {
    const rows = await db.select<SendRow>(`email_campaign_sends?select=status&campaign_id=eq.${q(campaign.id)}`);
    const count = (status: SendRow["status"]) => rows.filter((row) => row.status === status).length;
    const waiting = count("queued") + count("sending");
    await db.update(`email_campaigns?id=eq.${q(campaign.id)}&status=eq.sending`, {
      sent: count("sent"),
      failed: count("failed"),
      ...(waiting === 0 ? { status: "sent", finished_at: iso(now()) } : {}),
    });
  };

  /** A scheduled campaign whose time has come: lists its recipients once. */
  const start = async (campaign: CampaignRow) => {
    const [started] = await db.update<CampaignRow>(`email_campaigns?id=eq.${q(campaign.id)}&status=eq.scheduled`, { status: "sending", started_at: iso(now()) });
    if (!started) return;
    const emails = await audienceOf(started);
    await db.insertMany(
      "email_campaign_sends",
      emails.map((email) => ({ campaign_id: started.id, email })),
      "campaign_id,email",
    );
    await db.update(`email_campaigns?id=eq.${q(started.id)}`, { recipients: emails.length });
    if (emails.length === 0) await recount(started);
  };

  /** One recipient: claimed first (so two runs never send it twice), checked again, then sent. */
  const deliver = async (row: SendRow, campaign: CampaignRow): Promise<boolean> => {
    const where = `email_campaign_sends?campaign_id=eq.${q(row.campaign_id)}&email=eq.${q(row.email)}`;
    const [claimed] = await db.update<SendRow>(`${where}&status=eq.queued`, { status: "sending", claimed_at: iso(now()) });
    if (!claimed) return false;
    const [subscriber] = await db.select<SubscriberRow>(`email_subscribers?select=*&email=eq.${q(row.email)}`);
    if (!subscriber?.subscribed) {
      await db.update(where, { status: "skipped" });
      return false;
    }
    const locale = bookingLocale(subscriber.locale);
    const email = campaignEmail({
      subject: campaign.subject,
      body: campaign.body,
      name: subscriber.name,
      locale,
      unsubscribeUrl: unsubscribePage(locale, subscriber.token, campaign.id),
      siteUrl: env.siteUrl,
    });
    const ok = await sendEmail(env, fetcher, subscriber.email, email, `campaign-${campaign.id}-${subscriber.email}`, {
      from: env.marketingFrom,
      headers: { "List-Unsubscribe": `<${oneClick(subscriber.token, campaign.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    await db.update(where, ok ? { status: "sent", sent_at: iso(now()) } : { status: "failed", error: "The email service didn't take it." });
    return ok;
  };

  /**
   * The sweep's part (and right after "Send now"): starts campaigns whose time
   * has come, sends the next batch within today's limit, updates the counts,
   * and clears old recipients' rows. Returns how many emails went out.
   */
  const sendDue = async (): Promise<number> => {
    if (!configured) return 0;
    await db.update(`email_campaign_sends?status=eq.sending&claimed_at=lt.${q(iso(now() - STUCK_AFTER))}`, {
      status: "failed",
      error: "Interrupted while sending; not sent again in case it went out.",
    });
    for (const campaign of await db.select<CampaignRow>(`email_campaigns?select=*&status=eq.scheduled&send_at=lt.${q(iso(now() + 1000))}`)) await start(campaign);

    const sending = await db.select<CampaignRow>("email_campaigns?select=*&status=eq.sending&order=started_at.asc");
    const byId = new Map(sending.map((campaign) => [campaign.id, campaign]));
    const room = Math.min(BATCH, Math.max(0, env.marketingDailyLimit - (await sentToday())));
    let sent = 0;
    if (room > 0 && sending.length > 0) {
      const queued: SendRow[] = [];
      for (const campaign of sending) {
        if (queued.length >= room) break;
        queued.push(...(await db.select<SendRow>(`email_campaign_sends?select=campaign_id,email,status&campaign_id=eq.${q(campaign.id)}&status=eq.queued&limit=${room - queued.length}`)).slice(0, room - queued.length));
      }
      for (const row of queued) {
        const campaign = byId.get(row.campaign_id);
        if (campaign && (await deliver(row, campaign))) sent += 1;
      }
    }
    for (const campaign of sending) await recount(campaign);

    const old = await db.select<{ id: string }>(`email_campaigns?select=id&status=in.(sent,cancelled)&finished_at=lt.${q(iso(now() - KEEP_SENDS))}`);
    for (const part of chunks(old.map((campaign) => campaign.id))) await db.remove(`email_campaign_sends?campaign_id=in.(${list(part)})`);
    return sent;
  };

  const answer = (campaign: CampaignRow): Omit<CampaignActionResponse, "ok"> => ({ status: campaign.status, sendAt: campaign.send_at, recipients: campaign.recipients });

  return {
    configured,

    /** "Send me offers and festival greetings" ticked when booking: a fresh yes (even after unsubscribing before). */
    subscribeFromBooking: async (email: string, name: string, locale: string) => {
      try {
        await db.upsert("email_subscribers", {
          email: email.trim().toLowerCase(),
          name: name.trim().slice(0, 80),
          locale: bookingLocale(locale),
          subscribed: true,
          changed_by: "booking",
          changed_at: iso(now()),
        });
      } catch (error) {
        // Never in the way of a booking.
        console.error("subscribing from a booking failed", error);
      }
    },

    /**
     * A client's corrected email takes their subscription, tags and Loyal
     * along (the new email's own subscription and Loyal win if it has them).
     */
    moveClient: async (from: string, to: string) => {
      if (from === to) return;
      const [subscribed] = await db.select<{ email: string }>(`email_subscribers?select=email&email=eq.${q(to)}`);
      if (!subscribed) await db.update(`email_subscribers?email=eq.${q(from)}`, { email: to });
      const [loyalty] = await db.select<{ email: string }>(`client_loyalty?select=email&email=eq.${q(to)}`);
      if (!loyalty) await db.update(`client_loyalty?email=eq.${q(from)}`, { email: to });
      const tags = await db.select<{ tag_id: string }>(`client_tag_members?select=tag_id&email=eq.${q(from)}`);
      await db.insertMany(
        "client_tag_members",
        tags.map((row) => ({ tag_id: row.tag_id, email: to })),
        "tag_id,email",
      );
      await db.remove(`client_tag_members?email=eq.${q(from)}`);
      await db.remove(`client_loyalty?email=eq.${q(from)}`);
    },

    /** An owner sends a draft now (no `at`) or at a time: checked, then sent by the sweep (now: started at once). */
    schedule: async (id: string, at?: string): Promise<Omit<CampaignActionResponse, "ok">> => {
      if (!configured) throw new CampaignProblem(503, "not_configured", "Emails aren't set up yet.");
      const campaign = await campaignById(id);
      if (!campaign) throw new CampaignProblem(404, "not_found", "No such campaign.");
      if (campaign.status !== "draft") throw new CampaignProblem(409, "not_draft", "This campaign was already sent or scheduled.");
      if (!campaign.subject.trim() || !campaign.body.trim()) throw new CampaignProblem(400, "empty", "Write a subject and the email first.");
      const when = at ? Date.parse(at) : now();
      if (Number.isNaN(when) || when > now() + MAX_AHEAD) throw new CampaignProblem(400, "bad_time", "Choose a time within the next 60 days.");
      if ((await audienceOf(campaign)).length === 0) throw new CampaignProblem(409, "no_recipients", "Nobody in this campaign is subscribed.");
      const [scheduled] = await db.update<CampaignRow>(`email_campaigns?id=eq.${q(id)}&status=eq.draft`, { status: "scheduled", send_at: iso(Math.max(when, now())) });
      if (!scheduled) throw new CampaignProblem(409, "not_draft", "This campaign was already sent or scheduled.");
      if (when <= now() + MINUTE) await sendDue();
      return answer((await campaignById(id)) ?? scheduled);
    },

    /** Unschedules a campaign (back to a draft), or stops one going out (the rest aren't sent). */
    cancel: async (id: string): Promise<Omit<CampaignActionResponse, "ok">> => {
      const [unscheduled] = await db.update<CampaignRow>(`email_campaigns?id=eq.${q(id)}&status=eq.scheduled`, { status: "draft", send_at: null });
      if (unscheduled) return answer(unscheduled);
      const [stopped] = await db.update<CampaignRow>(`email_campaigns?id=eq.${q(id)}&status=eq.sending`, { status: "cancelled", finished_at: iso(now()) });
      if (!stopped) throw new CampaignProblem(409, "not_running", "This campaign isn't scheduled or sending.");
      await db.update(`email_campaign_sends?campaign_id=eq.${q(id)}&status=eq.queued`, { status: "skipped" });
      return answer(stopped);
    },

    /** The campaign to the owner's own inbox, marked as a test (any status). */
    test: async (id: string, to: string, name: string) => {
      if (!configured) throw new CampaignProblem(503, "not_configured", "Emails aren't set up yet.");
      const campaign = await campaignById(id);
      if (!campaign) throw new CampaignProblem(404, "not_found", "No such campaign.");
      if (!campaign.subject.trim() || !campaign.body.trim()) throw new CampaignProblem(400, "empty", "Write a subject and the email first.");
      const email = campaignEmail({ subject: campaign.subject, body: campaign.body, name, locale: "en", unsubscribeUrl: `${env.siteUrl}/en/unsubscribe/?t=test`, siteUrl: env.siteUrl, test: true });
      const ok = await sendEmail(env, fetcher, to, email, `campaign-test-${id}-${now()}`, { from: env.marketingFrom });
      if (!ok) throw new CampaignProblem(503, "email_failed", "The test email couldn't be sent. Please try again.");
    },

    /** The unsubscribe link (or the mail app's button): no more marketing emails; counted on the campaign it came from. */
    unsubscribe: async (token: string, campaignId?: string): Promise<boolean> => {
      const [before] = await db.select<SubscriberRow>(`email_subscribers?select=email,subscribed&token=eq.${q(token)}`);
      if (!before) throw new CampaignProblem(404, "not_found", "This link isn't valid any more.");
      if (!before.subscribed) return false;
      await db.update(`email_subscribers?token=eq.${q(token)}`, { subscribed: false, changed_by: "link", changed_at: iso(now()) });
      const campaign = campaignId ? await campaignById(campaignId) : null;
      if (campaign) await db.update(`email_campaigns?id=eq.${q(campaign.id)}`, { unsubscribed: campaign.unsubscribed + 1 });
      return false;
    },

    /** "Subscribe again" on the unsubscribe page, for someone who clicked by mistake. */
    resubscribe: async (token: string): Promise<boolean> => {
      const [changed] = await db.update(`email_subscribers?token=eq.${q(token)}`, { subscribed: true, changed_by: "link", changed_at: iso(now()) });
      if (!changed) throw new CampaignProblem(404, "not_found", "This link isn't valid any more.");
      return true;
    },

    /** The unsubscribe page's language for a link's token (mail apps that open the link instead of posting). */
    localeOf: async (token: string): Promise<BookingLocale> => {
      const [subscriber] = await db.select<SubscriberRow>(`email_subscribers?select=locale&token=eq.${q(token)}`);
      return bookingLocale(subscriber?.locale);
    },

    unsubscribePage,
    sendDue,
  };
};

export type Marketing = ReturnType<typeof createMarketing>;
