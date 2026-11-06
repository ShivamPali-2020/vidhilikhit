import { loyalEmails } from "../../../../src/lib/clients/loyalty.ts";
import type { CampaignActionResponse } from "../../../../src/types/api.ts";
import { bookingLocale, type BookingLocale } from "../emails/booking-emails.ts";
import { emailProvider, sendEmailWithReason, toBase64, type EmailAttachment } from "../emails/send.ts";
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
/** Pictures in campaign emails (public: emails show them by link) and files attached to them (private, kept only while sending). */
export const IMAGES_BUCKET = "campaign-images";
export const FILES_BUCKET = "campaign-files";
/** A picture's address in an email: the public link to it. */
const IMAGE_LINK = /\/storage\/v1\/object\/public\/campaign-images\/([^\s)"']+)/g;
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
  /** Files attached to its emails: the name the client sees, and where it's stored (`campaign-files/<id>/<path>`, while it goes out). */
  attachments?: { name: string; path: string; size: number; type: string }[];
};

/** `subscribed`: yes, no, or null (never asked; on the list only so a hand-picked campaign's email can be unsubscribed from). */
type SubscriberRow = { email: string; name: string; locale: string; subscribed: boolean | null; token: string };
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
 * link (and the one-click `List-Unsubscribe` header). "Everyone subscribed"
 * and the Loyal clients get it only when they said yes; clients an owner
 * picked by hand (chosen, or a tag) get it unless they said no. That's
 * checked again just before each email goes, so an unsubscribed client is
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

  /** Clients an owner picked by hand: they get it unless they said no (the others only when they said yes). */
  const handPicked = (campaign: CampaignRow) => campaign.audience === "chosen" || campaign.audience === "tag";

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

  /**
   * The emails a campaign goes to, worked out now (so it follows who is Loyal
   * or tagged when it sends): those who said yes, or for clients picked by
   * hand, everyone but those who said no.
   */
  const audienceOf = async (campaign: CampaignRow): Promise<string[]> => {
    const candidates = await candidatesOf(campaign);
    if (candidates === null) return (await db.select<{ email: string }>("email_subscribers?select=email&subscribed=eq.true")).map((row) => row.email);
    const chosen = [...new Set(candidates.map((email) => email.trim().toLowerCase()).filter((email) => email.includes("@")))];
    const answer = handPicked(campaign) ? "false" : "true";
    const found = new Set<string>();
    for (const part of chunks(chosen)) {
      for (const row of await db.select<{ email: string }>(`email_subscribers?select=email&subscribed=eq.${answer}&email=in.(${list(part)})`)) found.add(row.email);
    }
    return handPicked(campaign) ? chosen.filter((email) => !found.has(email)) : chosen.filter((email) => found.has(email));
  };

  /**
   * Hand-picked clients who never said yes or no get a row (subscribed null)
   * before they're emailed: it holds their unsubscribe link, and their name
   * and language from their latest booking.
   */
  const listUnasked = async (emails: readonly string[]) => {
    for (const part of chunks(emails)) {
      const listed = new Set((await db.select<{ email: string }>(`email_subscribers?select=email&email=in.(${list(part)})`)).map((row) => row.email));
      const missing = part.filter((email) => !listed.has(email));
      if (missing.length === 0) continue;
      const bookings = await db.select<{ contact_email: string; contact_name: string; locale: string }>(
        `bookings?select=contact_email,contact_name,locale&contact_email=in.(${list(missing)})&order=created_at.desc`,
      );
      await db.insertMany(
        "email_subscribers",
        missing.map((email) => {
          const latest = bookings.find((row) => row.contact_email.toLowerCase() === email);
          return { email, name: (latest?.contact_name ?? "").trim().slice(0, 80), locale: bookingLocale(latest?.locale), subscribed: null, changed_by: "team" };
        }),
        "email",
      );
    }
  };

  const fileNames = (campaign: CampaignRow) => (campaign.attachments ?? []).map((file) => file.name);

  /** A campaign's attached files, ready to attach (null when one is missing). */
  const attachmentsOf = async (campaign: CampaignRow): Promise<EmailAttachment[] | null> => {
    const files: EmailAttachment[] = [];
    for (const file of campaign.attachments ?? []) {
      const bytes = await db.storage.download(FILES_BUCKET, `${campaign.id}/${file.path}`);
      if (!bytes) return null;
      files.push({ name: file.name, content: toBase64(bytes) });
    }
    return files;
  };

  /** Deletes a campaign's attached files once it's gone out or stopped (its list of names stays). */
  const dropFiles = async (campaignId: string) => {
    try {
      const stored = await db.storage.list(FILES_BUCKET, campaignId);
      await db.storage.remove(FILES_BUCKET, stored.filter((item) => !item.folder).map((item) => `${campaignId}/${item.name}`));
    } catch (error) {
      // Tried again by the sweep's clean-up.
      console.error(`removing campaign ${campaignId}'s files failed`, error);
    }
  };

  /** Pictures uploaded for a campaign but taken out of its text before it was sent. */
  const dropUnusedPictures = async (campaign: CampaignRow) => {
    const used = new Set([...campaign.body.matchAll(IMAGE_LINK)].map((match) => decodeURIComponent(match[1] ?? "")));
    const stored = await db.storage.list(IMAGES_BUCKET, campaign.id);
    await db.storage.remove(
      IMAGES_BUCKET,
      stored.filter((item) => !item.folder && !used.has(`${campaign.id}/${item.name}`)).map((item) => `${campaign.id}/${item.name}`),
    );
  };

  /**
   * Keeps Storage to what's needed: attached files only for campaigns still
   * to go out (drafts, scheduled, sending), pictures only for campaigns that
   * still exist (a deleted draft's go; a campaign that emailed anyone can't
   * be deleted). Runs with the sweep.
   */
  const cleanStorage = async () => {
    const campaigns = await db.select<{ id: string; status: string }>("email_campaigns?select=id,status");
    const exists = new Set(campaigns.map((campaign) => campaign.id));
    const pending = new Set(campaigns.filter((campaign) => ["draft", "scheduled", "sending"].includes(campaign.status)).map((campaign) => campaign.id));
    for (const folder of (await db.storage.list(FILES_BUCKET, "")).filter((item) => item.folder && !pending.has(item.name))) await dropFiles(folder.name);
    for (const folder of (await db.storage.list(IMAGES_BUCKET, "")).filter((item) => item.folder && !exists.has(item.name))) {
      const stored = await db.storage.list(IMAGES_BUCKET, folder.name);
      await db.storage.remove(IMAGES_BUCKET, stored.filter((item) => !item.folder).map((item) => `${folder.name}/${item.name}`));
    }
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
    const [updated] = await db.update<CampaignRow>(`email_campaigns?id=eq.${q(campaign.id)}&status=eq.sending`, {
      sent: count("sent"),
      failed: count("failed"),
      ...(waiting === 0 ? { status: "sent", finished_at: iso(now()) } : {}),
    });
    // Gone out to everyone: its attached files aren't needed any more.
    if (updated && waiting === 0) await dropFiles(campaign.id);
  };

  /** A scheduled campaign whose time has come: lists its recipients once. */
  const start = async (campaign: CampaignRow) => {
    const [started] = await db.update<CampaignRow>(`email_campaigns?id=eq.${q(campaign.id)}&status=eq.scheduled`, { status: "sending", started_at: iso(now()) });
    if (!started) return;
    const emails = await audienceOf(started);
    if (handPicked(started)) await listUnasked(emails);
    await db.insertMany(
      "email_campaign_sends",
      emails.map((email) => ({ campaign_id: started.id, email })),
      "campaign_id,email",
    );
    await db.update(`email_campaigns?id=eq.${q(started.id)}`, { recipients: emails.length });
    if (emails.length === 0) await recount(started);
  };

  /** One recipient: claimed first (so two runs never send it twice), checked again, then sent. */
  const deliver = async (row: SendRow, campaign: CampaignRow, attachments: EmailAttachment[] | null): Promise<boolean> => {
    const where = `email_campaign_sends?campaign_id=eq.${q(row.campaign_id)}&email=eq.${q(row.email)}`;
    const [claimed] = await db.update<SendRow>(`${where}&status=eq.queued`, { status: "sending", claimed_at: iso(now()) });
    if (!claimed) return false;
    const [subscriber] = await db.select<SubscriberRow>(`email_subscribers?select=*&email=eq.${q(row.email)}`);
    // Said no since (or, unless picked by hand, never said yes): not sent.
    if (!subscriber || subscriber.subscribed === false || (subscriber.subscribed !== true && !handPicked(campaign))) {
      await db.update(where, { status: "skipped" });
      return false;
    }
    if (!attachments) {
      await db.update(where, { status: "failed", error: "An attached file was missing." });
      return false;
    }
    const locale = bookingLocale(subscriber.locale);
    const email = campaignEmail({
      subject: campaign.subject,
      body: campaign.body,
      kind: campaign.kind,
      files: fileNames(campaign),
      name: subscriber.name,
      locale,
      unsubscribeUrl: unsubscribePage(locale, subscriber.token, campaign.id),
      siteUrl: env.siteUrl,
      chosen: subscriber.subscribed !== true,
    });
    const result = await sendEmailWithReason(env, fetcher, subscriber.email, email, `campaign-${campaign.id}-${subscriber.email}`, {
      from: env.marketingFrom,
      headers: { "List-Unsubscribe": `<${oneClick(subscriber.token, campaign.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      attachments,
    });
    await db.update(where, result.ok ? { status: "sent", sent_at: iso(now()) } : { status: "failed", error: result.reason.slice(0, 300) });
    return result.ok;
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
      // Each campaign's files are read once a run, not once an email.
      const files = new Map<string, EmailAttachment[] | null>();
      for (const row of queued) {
        const campaign = byId.get(row.campaign_id);
        if (!campaign) continue;
        if (!files.has(campaign.id)) files.set(campaign.id, await attachmentsOf(campaign));
        if (await deliver(row, campaign, files.get(campaign.id) ?? null)) sent += 1;
      }
    }
    for (const campaign of sending) await recount(campaign);

    // Who each finished campaign went to is needed only to count today's emails: cleared the day after.
    const midnight = Math.floor((now() + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
    const old = await db.select<{ id: string }>(`email_campaigns?select=id&status=in.(sent,cancelled)&finished_at=lt.${q(iso(midnight))}`);
    for (const part of chunks(old.map((campaign) => campaign.id))) await db.remove(`email_campaign_sends?campaign_id=in.(${list(part)})`);
    try {
      await cleanStorage();
    } catch (error) {
      console.error("cleaning campaign storage failed", error);
    }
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
      if ((await audienceOf(campaign)).length === 0) throw new CampaignProblem(409, "no_recipients", "Nobody in this campaign can get it.");
      if ((campaign.attachments ?? []).length > 0) {
        const stored = new Set((await db.storage.list(FILES_BUCKET, campaign.id)).map((item) => item.name));
        const missing = (campaign.attachments ?? []).find((file) => !stored.has(file.path));
        if (missing) throw new CampaignProblem(409, "file_missing", `${missing.name} is missing. Remove it and attach it again.`);
      }
      await dropUnusedPictures(campaign).catch((error: unknown) => console.error(`tidying campaign ${id}'s pictures failed`, error));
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
      await dropFiles(id);
      return answer(stopped);
    },

    /**
     * The campaign to the owner's own inbox, marked as a test (any status).
     * Says which sender it went from and the email service's id for it, so
     * the dashboard can follow what became of it (`emailDelivery`).
     */
    test: async (id: string, to: string, name: string): Promise<{ from: string; messageId: string | null }> => {
      if (!configured) throw new CampaignProblem(503, "not_configured", "Emails aren't set up yet.");
      const campaign = await campaignById(id);
      if (!campaign) throw new CampaignProblem(404, "not_found", "No such campaign.");
      if (!campaign.subject.trim() || !campaign.body.trim()) throw new CampaignProblem(400, "empty", "Write a subject and the email first.");
      const attachments = await attachmentsOf(campaign);
      if (!attachments) throw new CampaignProblem(409, "file_missing", "An attached file is missing. Remove it and attach it again.");
      const email = campaignEmail({
        subject: campaign.subject,
        body: campaign.body,
        kind: campaign.kind,
        files: fileNames(campaign),
        name,
        locale: "en",
        unsubscribeUrl: `${env.siteUrl}/en/unsubscribe/?t=test`,
        siteUrl: env.siteUrl,
        test: true,
      });
      const result = await sendEmailWithReason(env, fetcher, to, email, `campaign-test-${id}-${now()}`, { from: env.marketingFrom, attachments });
      // The email service's own words, so the owner (or whoever set it up) can fix it.
      if (!result.ok) throw new CampaignProblem(503, "email_failed", result.reason);
      return { from: env.marketingFrom, messageId: result.id };
    },

    /** The unsubscribe link (or the mail app's button): no more marketing emails; counted on the campaign it came from. */
    unsubscribe: async (token: string, campaignId?: string): Promise<boolean> => {
      const [before] = await db.select<SubscriberRow>(`email_subscribers?select=email,subscribed&token=eq.${q(token)}`);
      if (!before) throw new CampaignProblem(404, "not_found", "This link isn't valid any more.");
      if (before.subscribed === false) return false;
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
