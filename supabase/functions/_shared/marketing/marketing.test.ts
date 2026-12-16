import { beforeEach, describe, expect, it } from "vitest";
import type { CampaignActionResponse, CreateOrderRequest, EmailDeliveryResponse, SubscriptionResponse, SweepResponse, TestCampaignResponse } from "../../../../src/types/api.ts";
import { createApp } from "../app.ts";
import { readEnv } from "../env.ts";
import { createWorld, SUPABASE } from "../test-fakes.ts";
import { emailLinkId } from "../../../../src/lib/marketing/links.ts";
import { campaignBody, campaignEmail } from "./marketing-email.ts";

const envWith = (extra: Record<string, string> = {}) =>
  readEnv(
    {
      SUPABASE_URL: SUPABASE,
      SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
      SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
      RAZORPAY_KEY_ID: "rzp_test_key",
      RAZORPAY_KEY_SECRET: "razorpay-secret",
      PAYMENT_PROVIDER: "razorpay",
      CRON_SECRET: "cron-secret",
      RESEND_API_KEY: "re_test",
      EMAIL_FROM: "Vidhilikhit <no-reply@vidhilikhit.example>",
      MARKETING_FROM: "Siddhesh · Vidhilikhit <no-reply@vidhilikhit.example>",
      SITE_URL: "https://vidhilikhit.example",
      ...extra,
    },
    "node",
  );

/** Monday 2 November 2026, 8 am IST. */
let clock = Date.parse("2026-11-02T08:00:00+05:30");
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

const post = (path: string, body: unknown, token?: string, headers: Record<string, string> = {}) =>
  app.request(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;

const subscriber = (email: string, subscribed = true, locale = "en", name = "") => ({
  email,
  name,
  locale,
  subscribed,
  changed_by: "team",
  token: crypto.randomUUID(),
});

const draft = (overrides: Record<string, unknown> = {}) => {
  const row = {
    id: crypto.randomUUID(),
    kind: "greeting",
    subject: "Happy Diwali, {name}",
    body: "### Shubh Deepavali\n\nWishing you **light** and peace. Read more at https://vidhilikhit.example/blog/diwali.",
    audience: "all",
    chosen: [],
    tag_id: null,
    status: "draft",
    send_at: null,
    started_at: null,
    finished_at: null,
    recipients: 0,
    sent: 0,
    failed: 0,
    unsubscribed: 0,
    ...overrides,
  };
  world.tables.email_campaigns!.push(row);
  return row;
};

const campaign = (id: string) => world.tables.email_campaigns!.find((row) => row.id === id)!;
const marketingEmails = () => world.emails.filter((email) => email.key.startsWith("campaign-"));

beforeEach(() => {
  clock = Date.parse("2026-11-02T08:00:00+05:30");
  world = createWorld(() => clock);
  app = createApp(envWith(), world.fetcher, () => clock);
});

describe("subscribing", () => {
  const order = (marketing?: boolean): CreateOrderRequest => ({
    service: "career-consultation",
    startsAt: "2026-11-03T04:30:00.000Z",
    locale: "hi",
    contact: { name: "Asha Patil", email: "Asha@Example.com", phone: "+919876543210" },
    details: { birth: { name: "Asha", date: "1994-08-15", time: "06:45", place: { name: "Pusad", latitude: 19.91, longitude: 77.57, timeZone: "Asia/Kolkata" } } },
    ...(marketing === undefined ? {} : { marketing }),
  });

  it("happens only when the client ticks the box while booking", async () => {
    await post("/bookings/order", order());
    await post("/bookings/order", order(false));
    expect(world.tables.email_subscribers).toEqual([]);
    await post("/bookings/order", order(true));
    expect(world.tables.email_subscribers).toEqual([
      expect.objectContaining({ email: "asha@example.com", name: "Asha Patil", locale: "hi", subscribed: true, changed_by: "booking" }),
    ]);
  });

  it("moves with a client's corrected email, with their tags and Loyal", async () => {
    await post("/bookings/order", order(true));
    world.tables.client_loyalty!.push({ email: "asha@example.com", loyal: true });
    world.tables.client_tag_members!.push({ tag_id: "tag-vip", email: "asha@example.com" });
    expect((await post("/admin/clients", { email: "asha@example.com", name: "Asha Patil", phone: "", locale: "hi", newEmail: "asha.patil@example.com" }, "owner-token")).status).toBe(200);
    expect(world.tables.email_subscribers!.map((row) => row.email)).toEqual(["asha.patil@example.com"]);
    expect(world.tables.client_loyalty!.map((row) => row.email)).toEqual(["asha.patil@example.com"]);
    expect(world.tables.client_tag_members!.map((row) => [row.tag_id, row.email])).toEqual([["tag-vip", "asha.patil@example.com"]]);
  });
});

describe("campaigns", () => {
  beforeEach(() => {
    world.tables.email_subscribers!.push(
      subscriber("asha@example.com", true, "hi", "Asha Patil"),
      subscriber("ravi@example.com", true, "en", "Ravi Deshmukh"),
      subscriber("meera@example.com", false, "mr", "Meera"),
    );
  });

  it("go now to every subscribed client in their language, with their name and an unsubscribe link", async () => {
    const { id } = draft();
    const response = await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    expect(await response.json()).toEqual({ ok: true, status: "sent", sendAt: expect.any(String), recipients: 2 } satisfies CampaignActionResponse);
    const sent = marketingEmails();
    expect(sent.map((email) => email.to).sort()).toEqual(["asha@example.com", "ravi@example.com"]);
    const asha = sent.find((email) => email.to === "asha@example.com")!;
    expect(asha.subject).toBe("Happy Diwali, Asha");
    expect(asha.from).toBe("Siddhesh · Vidhilikhit <no-reply@vidhilikhit.example>");
    expect(asha.html).toContain("<strong>light</strong>");
    // Links to the website carry the campaign's tags (the text shown stays as written), so its visits are counted.
    expect(asha.html).toContain(`href="https://vidhilikhit.example/blog/diwali?utm_source=email&amp;utm_medium=email&amp;utm_campaign=happy-diwali&amp;utm_id=${emailLinkId(id)}"`);
    expect(asha.html).toContain(">https://vidhilikhit.example/blog/diwali</a>");
    expect(asha.html).toContain("ईमेल पाना बंद करें");
    const token = world.tables.email_subscribers!.find((row) => row.email === "asha@example.com")!.token;
    expect(asha.html).toContain(`https://vidhilikhit.example/hi/unsubscribe/?t=${token}&amp;c=${id}`);
    expect(asha.headers).toEqual({
      "List-Unsubscribe": `<${SUPABASE}/functions/v1/api/marketing/unsubscribe?t=${token}&c=${id}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(campaign(id)).toMatchObject({ status: "sent", recipients: 2, sent: 2, failed: 0 });

    // Sent once: the sweep and a second click send nothing more.
    await sweep();
    expect((await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).status).toBe(409);
    expect(marketingEmails()).toHaveLength(2);
  });

  it("go to every chosen client, asked or not, but never to one who said no", async () => {
    // Kiran booked but never said yes or no.
    world.tables.bookings!.push({ id: "kiran-1", contact_email: "kiran@example.com", contact_name: "Kiran Joshi", locale: "mr", status: "completed", created_at: "2026-10-01T05:00:00.000Z" });
    const { id } = draft({ audience: "chosen", chosen: ["Ravi@example.com", "meera@example.com", "kiran@example.com"] });
    expect(await (await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).json()).toMatchObject({ recipients: 2 });
    expect(marketingEmails().map((email) => email.to).sort()).toEqual(["kiran@example.com", "ravi@example.com"]);

    // Kiran's email is in their language, with their name and an unsubscribe link of their own; they're still not subscribed.
    const kiran = marketingEmails().find((email) => email.to === "kiran@example.com")!;
    expect(kiran.subject).toBe("Happy Diwali, Kiran");
    const row = world.tables.email_subscribers!.find((item) => item.email === "kiran@example.com")!;
    expect(row).toMatchObject({ name: "Kiran Joshi", locale: "mr", subscribed: null });
    expect(kiran.html).toContain(`https://vidhilikhit.example/mr/unsubscribe/?t=${row.token}&amp;c=${id}`);
    // Never told they said yes: the footer says Siddhesh sent it himself.
    expect(kiran.html).toContain("सिद्धेश यांनी स्वतः");
    expect(kiran.html).not.toContain("होकार दिला होता");
    expect(marketingEmails().find((email) => email.to === "ravi@example.com")!.text).toContain("because you said yes");

    // "Everyone subscribed" still means those who said yes.
    const everyone = draft();
    expect(await (await post(`/admin/campaigns/${everyone.id}/send`, {}, "owner-token")).json()).toMatchObject({ recipients: 2 });
    expect(marketingEmails().filter((email) => email.key.includes(everyone.id)).map((email) => email.to).sort()).toEqual(["asha@example.com", "ravi@example.com"]);

    // Once Kiran unsubscribes, choosing them again sends nothing.
    expect(await (await post("/marketing/unsubscribe", { token: row.token, campaign: id })).json()).toEqual({ ok: true, subscribed: false });
    expect(row.subscribed).toBe(false);
    expect(campaign(id).unsubscribed).toBe(1);
    const nobody = draft({ audience: "chosen", chosen: ["meera@example.com", "kiran@example.com"] });
    const refused = await post(`/admin/campaigns/${nobody.id}/send`, {}, "owner-token");
    expect(refused.status).toBe(409);
    expect(nobody.status).toBe("draft");
  });

  it("go to the Loyal clients as they are when it sends: 10 sessions held, or an owner's choice", async () => {
    const held = (email: string, count: number, status = "completed") =>
      Array.from({ length: count }, (_, index) => ({ id: `${email}-${status}-${index}`, contact_email: email, status, ends_at: "2026-10-01T05:00:00.000Z" }));
    world.tables.bookings!.push(...held("asha@example.com", 9), ...held("asha@example.com", 1, "confirmed"), ...held("ravi@example.com", 9), ...held("ravi@example.com", 4, "cancelled"));
    world.tables.client_loyalty!.push({ email: "meera@example.com", loyal: true });
    const { id } = draft({ audience: "loyal" });
    expect(await (await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).json()).toMatchObject({ recipients: 1 });
    // Ravi has 9 sessions; Meera is Loyal by choice but unsubscribed.
    expect(marketingEmails().map((email) => email.to)).toEqual(["asha@example.com"]);

    world.tables.client_loyalty!.push({ email: "asha@example.com", loyal: false });
    const again = draft({ audience: "loyal" });
    expect((await post(`/admin/campaigns/${again.id}/send`, {}, "owner-token")).status).toBe(409);
  });

  it("go to a tag's clients except those who said no, and to nobody once the tag is gone", async () => {
    world.tables.client_tags!.push({ id: "tag-family", name: "Family" });
    world.tables.client_tag_members!.push(
      { tag_id: "tag-family", email: "ravi@example.com" },
      { tag_id: "tag-family", email: "meera@example.com" },
      { tag_id: "tag-family", email: "aai@example.com" },
    );
    const { id } = draft({ audience: "tag", tag_id: "tag-family" });
    await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    // Meera said no; Aai never booked or said yes, and is greeted as a friend in English.
    expect(marketingEmails().map((email) => email.to).sort()).toEqual(["aai@example.com", "ravi@example.com"]);
    expect(world.tables.email_subscribers!.find((row) => row.email === "aai@example.com")).toMatchObject({ name: "", locale: "en", subscribed: null });

    const orphan = draft({ audience: "tag", tag_id: null });
    expect((await post(`/admin/campaigns/${orphan.id}/send`, {}, "owner-token")).status).toBe(409);
  });

  it("wait for their time, can be unscheduled, and never reach someone who unsubscribed meanwhile", async () => {
    const { id } = draft();
    const at = new Date(clock + 2 * 3_600_000).toISOString();
    expect(await (await post(`/admin/campaigns/${id}/send`, { at }, "owner-token")).json()).toMatchObject({ status: "scheduled", sendAt: at, recipients: 0 });
    await sweep();
    expect(marketingEmails()).toHaveLength(0);

    expect(await (await post(`/admin/campaigns/${id}/cancel`, {}, "owner-token")).json()).toMatchObject({ status: "draft", sendAt: null });
    await post(`/admin/campaigns/${id}/send`, { at }, "owner-token");

    const ravi = world.tables.email_subscribers!.find((row) => row.email === "ravi@example.com")!;
    await post("/marketing/unsubscribe", { token: ravi.token });
    clock += 2 * 3_600_000;
    expect((await sweep()).campaignEmails).toBe(1);
    expect(marketingEmails().map((email) => email.to)).toEqual(["asha@example.com"]);
    expect(campaign(id)).toMatchObject({ status: "sent", recipients: 1, sent: 1 });
  });

  it("stop at the daily limit and carry on the next day", async () => {
    app = createApp(envWith({ MARKETING_DAILY_LIMIT: "1" }), world.fetcher, () => clock);
    const { id } = draft();
    expect(await (await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).json()).toMatchObject({ status: "sending", recipients: 2 });
    await sweep();
    expect(marketingEmails()).toHaveLength(1);
    expect(campaign(id)).toMatchObject({ status: "sending", sent: 1 });

    clock = Date.parse("2026-11-03T00:10:00+05:30");
    expect((await sweep()).campaignEmails).toBe(1);
    expect(campaign(id)).toMatchObject({ status: "sent", sent: 2 });
  });

  it("list everyone past the API's 1,000-row limit, and count them all", async () => {
    app = createApp(envWith({ MARKETING_DAILY_LIMIT: "1" }), world.fetcher, () => clock);
    for (let index = 0; index < 2500; index += 1) world.tables.email_subscribers!.push(subscriber(`reader${index}@example.com`));
    const { id } = draft();
    expect(await (await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).json()).toMatchObject({ status: "sending", recipients: 2502 });
    expect(world.tables.email_campaign_sends!.filter((row) => row.campaign_id === id)).toHaveLength(2502);
    await sweep();
    expect(campaign(id)).toMatchObject({ status: "sending", recipients: 2502, sent: 1 });
  });

  it("can be stopped while going out", async () => {
    app = createApp(envWith({ MARKETING_DAILY_LIMIT: "1" }), world.fetcher, () => clock);
    const { id } = draft();
    await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    expect(await (await post(`/admin/campaigns/${id}/cancel`, {}, "owner-token")).json()).toMatchObject({ status: "cancelled" });
    clock += 86_400_000;
    await sweep();
    expect(marketingEmails()).toHaveLength(1);
  });

  it("send a test to the owner only, and are owners' alone", async () => {
    const { id } = draft();
    expect(await (await post(`/admin/campaigns/${id}/test`, {}, "owner-token")).json()).toEqual({
      ok: true,
      to: "owner@example.com",
      from: "Siddhesh · Vidhilikhit <no-reply@vidhilikhit.example>",
      messageId: expect.stringMatching(/^re_\d+$/),
    });
    expect(marketingEmails()).toEqual([expect.objectContaining({ to: "owner@example.com", subject: "[Test] Happy Diwali, friend" })]);
    expect(campaign(id).status).toBe("draft");

    for (const action of ["send", "cancel", "test"]) {
      expect((await post(`/admin/campaigns/${id}/${action}`, {}, "team-token")).status).toBe(403);
      expect((await post(`/admin/campaigns/${id}/${action}`, {}, "client-token")).status).toBe(403);
    }
  });

  it("say which sender a test went from, and what the email service did with it (Brevo's log, with the reason)", async () => {
    app = createApp(envWith({ BREVO_API_KEY: "xkeysib-test" }), world.fetcher, () => clock);
    const { id } = draft();
    const sent = (await (await post(`/admin/campaigns/${id}/test`, {}, "owner-token")).json()) as TestCampaignResponse;
    expect(sent).toMatchObject({ to: "owner@example.com", from: "Siddhesh · Vidhilikhit <no-reply@vidhilikhit.example>", messageId: expect.stringMatching(/^<.+@smtp-relay\.mailin\.fr>$/) });
    expect(marketingEmails()).toEqual([]);
    expect(world.emails.at(-1)).toMatchObject({ to: "owner@example.com", from: "Siddhesh · Vidhilikhit <no-reply@vidhilikhit.example>" });

    const messageId = sent.messageId!;
    world.settings.brevoEvents.push(
      { messageId, event: "blocked", reason: "DMARC policy of vidhilikhit.example: sender domain not authenticated", date: "2026-11-02T08:00:05+05:30", email: "owner@example.com" },
      { messageId, event: "requests", date: "2026-11-02T08:00:01+05:30", email: "owner@example.com" },
      { messageId: "<someone-else@smtp-relay.mailin.fr>", event: "delivered", date: "2026-11-02T08:00:02+05:30", email: "x@example.com" },
    );
    const log = async (token: string, messageIdParam = messageId) =>
      app.request(`/api/admin/campaigns/delivery?id=${encodeURIComponent(messageIdParam)}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(await (await log("owner-token")).json()).toEqual({
      ok: true,
      provider: "brevo",
      events: [
        { kind: "accepted", reason: null, at: "2026-11-02T08:00:01+05:30" },
        { kind: "blocked", reason: "DMARC policy of vidhilikhit.example: sender domain not authenticated", at: "2026-11-02T08:00:05+05:30" },
      ],
    } satisfies EmailDeliveryResponse);
    expect((await log("team-token")).status).toBe(403);
    expect((await log("owner-token", "not an id; drop table")).status).toBe(400);
  });

  it("follow a test sent through Resend by its last event", async () => {
    world.settings.resendLastEvent = "bounced";
    const { id } = draft();
    const sent = (await (await post(`/admin/campaigns/${id}/test`, {}, "owner-token")).json()) as TestCampaignResponse;
    const log = (await (await app.request(`/api/admin/campaigns/delivery?id=${sent.messageId!}`, { headers: { Authorization: "Bearer owner-token" } })).json()) as EmailDeliveryResponse;
    expect(log).toMatchObject({ provider: "resend", events: [{ kind: "bounced", reason: null }] });
  });

  it("don't go out without an email service", async () => {
    app = createApp(envWith({ RESEND_API_KEY: "" }), world.fetcher, () => clock);
    const { id } = draft();
    expect((await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).status).toBe(503);
  });
});

describe("campaigns with pictures and files", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  const pdf = { name: "Diwali offer.pdf", path: "Diwali-offer.pdf", size: 5, type: "application/pdf" };
  const picture = (id: string, name: string) => `${SUPABASE}/storage/v1/object/public/campaign-images/${id}/${name}`;

  beforeEach(() => {
    world.tables.email_subscribers!.push(subscriber("asha@example.com", true, "hi", "Asha Patil"), subscriber("ravi@example.com", true, "en", "Ravi"));
  });

  it("carry their files in every email, and the files are deleted once everyone has it (their names stay)", async () => {
    const { id } = draft({ attachments: [pdf] });
    world.storage.set(`campaign-files/${id}/Diwali-offer.pdf`, bytes("hello"));
    expect((await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).status).toBe(200);
    const sent = marketingEmails();
    expect(sent).toHaveLength(2);
    for (const email of sent) {
      expect(email.attachments).toEqual([{ filename: "Diwali offer.pdf", content: btoa("hello") }]);
    }
    expect(sent.find((email) => email.to === "ravi@example.com")!.html).toContain("Attached to this email: Diwali offer.pdf");
    expect(sent.find((email) => email.to === "asha@example.com")!.html).toContain("इस ईमेल के साथ संलग्न: Diwali offer.pdf");
    expect(campaign(id)).toMatchObject({ status: "sent", attachments: [pdf] });
    expect(world.storage.has(`campaign-files/${id}/Diwali-offer.pdf`)).toBe(false);
  });

  it("don't start when an attached file is missing, and say which", async () => {
    const { id } = draft({ attachments: [pdf] });
    const response = await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "file_missing", message: "Diwali offer.pdf is missing. Remove it and attach it again." } });
    expect(campaign(id).status).toBe("draft");
    expect(marketingEmails()).toEqual([]);
  });

  it("delete a stopped campaign's files at once", async () => {
    app = createApp(envWith({ MARKETING_DAILY_LIMIT: "1" }), world.fetcher, () => clock);
    const { id } = draft({ attachments: [pdf] });
    world.storage.set(`campaign-files/${id}/Diwali-offer.pdf`, bytes("hello"));
    await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    expect(world.storage.size).toBe(1);
    await post(`/admin/campaigns/${id}/cancel`, {}, "owner-token");
    expect(world.storage.size).toBe(0);
  });

  it("show their pictures, and drop the pictures taken out of the text before it went", async () => {
    const id = crypto.randomUUID();
    draft({ id, body: `### Shubh Deepavali\n\n![Diyas](${picture(id, "kept.jpg")})\n\n[Book now](https://vidhilikhit.example/{lang}/services/){button}` });
    world.storage.set(`campaign-images/${id}/kept.jpg`, bytes("jpg"));
    world.storage.set(`campaign-images/${id}/removed.jpg`, bytes("jpg"));
    await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    expect([...world.storage.keys()]).toEqual([`campaign-images/${id}/kept.jpg`]);
    const asha = marketingEmails().find((email) => email.to === "asha@example.com")!;
    expect(asha.html).toContain(`<img src="${picture(id, "kept.jpg")}"`);
    // A button to this website opens it in the client's language (with the campaign's tags).
    expect(asha.html).toContain('href="https://vidhilikhit.example/hi/services/?utm_source=email');
    expect(asha.html).toContain("पर्व की शुभकामनाएँ");
  });

  it("keep Storage to what's needed: the sweep clears finished campaigns' files and deleted drafts' pictures", async () => {
    const finished = draft({ status: "sent", finished_at: new Date(clock).toISOString() }).id;
    const live = draft().id;
    world.storage.set(`campaign-files/${finished}/a.pdf`, bytes("a"));
    world.storage.set(`campaign-files/${live}/b.pdf`, bytes("b"));
    world.storage.set(`campaign-images/${finished}/sent.jpg`, bytes("c"));
    world.storage.set(`campaign-images/deleted-draft/x.jpg`, bytes("d"));
    await sweep();
    expect([...world.storage.keys()].sort()).toEqual([`campaign-files/${live}/b.pdf`, `campaign-images/${finished}/sent.jpg`].sort());
  });

  it("keep who they went to, with what made each copy theirs (the name, the language)", async () => {
    const { id } = draft();
    await post(`/admin/campaigns/${id}/send`, {}, "owner-token");
    await sweep();
    clock = Date.parse("2026-11-20T10:00:00+05:30");
    await sweep();
    const sends = world.tables.email_campaign_sends!.filter((row) => row.campaign_id === id);
    expect(sends).toHaveLength(2);
    expect(sends.every((row) => row.status === "sent" && typeof row.sent_at === "string" && row.picked === false)).toBe(true);
    expect(sends.map((row) => [row.email, row.locale]).sort()).toEqual(
      sends.map((row) => [row.email, world.tables.email_subscribers!.find((item) => item.email === row.email)?.locale]).sort(),
    );
    expect(campaign(id)).toMatchObject({ status: "sent", recipients: 2, sent: 2 });
  });

  it("say why a test email was refused, in the email service's words", async () => {
    const { id } = draft();
    world.settings.emailDown = true;
    const response = await post(`/admin/campaigns/${id}/test`, {}, "owner-token");
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "email_failed", message: "Resend: down (500)" } });
  });

  it("work without the payment gateway's keys", async () => {
    app = createApp(envWith({ RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "" }), world.fetcher, () => clock);
    const { id } = draft();
    expect((await post(`/admin/campaigns/${id}/test`, {}, "owner-token")).status).toBe(200);
    expect((await post(`/admin/campaigns/${id}/send`, {}, "owner-token")).status).toBe(200);
  });
});

describe("the unsubscribe link", () => {
  it("unsubscribes at once, counts it on the campaign, and can be undone", async () => {
    world.tables.email_subscribers!.push(subscriber("asha@example.com", true, "mr"));
    const { id } = draft();
    const token = String(world.tables.email_subscribers![0]!.token);

    expect(await (await post("/marketing/unsubscribe", { token, campaign: id })).json()).toEqual({ ok: true, subscribed: false } satisfies SubscriptionResponse);
    expect(world.tables.email_subscribers![0]).toMatchObject({ subscribed: false, changed_by: "link" });
    expect(campaign(id).unsubscribed).toBe(1);
    await post("/marketing/unsubscribe", { token, campaign: id });
    expect(campaign(id).unsubscribed).toBe(1);

    expect(await (await post("/marketing/resubscribe", { token })).json()).toEqual({ ok: true, subscribed: true });
    expect(world.tables.email_subscribers![0]).toMatchObject({ subscribed: true });
  });

  it("works from a mail app's one-click button, and a plain visit only opens the page", async () => {
    world.tables.email_subscribers!.push(subscriber("asha@example.com", true, "hi"));
    const token = String(world.tables.email_subscribers![0]!.token);

    const visit = await app.request(`/api/marketing/unsubscribe?t=${token}`);
    expect(visit.status).toBe(303);
    expect(visit.headers.get("location")).toBe(`https://vidhilikhit.example/hi/unsubscribe/?t=${token}`);
    expect(world.tables.email_subscribers![0]!.subscribed).toBe(true);

    const oneClick = await app.request(`/api/marketing/unsubscribe?t=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    });
    expect(oneClick.status).toBe(200);
    expect(world.tables.email_subscribers![0]!.subscribed).toBe(false);
  });

  it("refuses a made-up or broken link", async () => {
    expect((await post("/marketing/unsubscribe", { token: crypto.randomUUID() })).status).toBe(404);
    expect((await post("/marketing/unsubscribe", { token: "nope" })).status).toBe(400);
  });
});

describe("the campaign email", () => {
  it("keeps headings, lists and line breaks, and escapes what the owner typed", () => {
    const { html, text } = campaignBody("### Offer\nLine one\nLine two\n\n- **20%** off\n- <script>x</script>\n\n3. Third");
    expect(html).toContain(">Offer</h2>");
    expect(html).toContain("Line one<br>Line two");
    expect(html).toContain("<li");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('<ol start="3"');
    expect(text).toBe("OFFER\n\nLine one\nLine two\n\n• 20% off\n• <script>x</script>\n\n3. Third");
  });

  it("draws pictures, buttons, a divider and offer cards, and leaves unsafe links as text", () => {
    const { html, text } = campaignBody(
      [
        "![A diya](https://cdn.example/d.jpg)",
        "> **Offer:** 20% off <b>",
        "---",
        "[Book now](https://vidhilikhit.example/en/services/){button}",
        "",
        "[Click](javascript:alert(1)){button}",
        "",
        '![x"onerror="y](https://cdn.example/x.jpg)',
      ].join("\n"),
    );
    expect(html).toContain('<img src="https://cdn.example/d.jpg" width="496" alt="A diya"');
    expect(html).toContain("<strong>Offer:</strong> 20% off &lt;b&gt;");
    expect(html).toContain('href="https://vidhilikhit.example/en/services/"');
    expect(html).toContain("Book now&nbsp;&rarr;");
    expect(html).not.toContain(`href="javascript`);
    expect(html).toContain("[Click](javascript:alert(1)){button}");
    expect(html).toContain('alt="x&quot;onerror=&quot;y"');
    expect(text).toContain("Book now: https://vidhilikhit.example/en/services/");
    expect(text).toContain("[A diya]");
  });

  it("names the kind of email at the top, in the client's language", () => {
    expect(campaignEmail({ subject: "S", body: "Hi", kind: "offer", name: "", locale: "mr", unsubscribeUrl: "https://x.example/u", siteUrl: "" }).html).toContain("खास ऑफर");
    expect(campaignEmail({ subject: "S", body: "Hi", name: "", locale: "en", unsubscribeUrl: "https://x.example/u", siteUrl: "" }).html).not.toContain("Special offer");
  });

  it("tags its links to the website (buttons and addresses in the text), not other sites or the unsubscribe link", () => {
    const tags = { source: "email", medium: "email", campaign: "diwali-offers", id: "em-1a2b3c4d" };
    const query = "utm_source=email&amp;utm_medium=email&amp;utm_campaign=diwali-offers&amp;utm_id=em-1a2b3c4d";
    const email = campaignEmail({
      subject: "Diwali offers",
      body: "[Book now](https://vidhilikhit.example/{lang}/services/){button}\n\nSee https://vidhilikhit.example/en/remedies/ and https://youtube.com/@vidhilikhit.",
      name: "Asha",
      locale: "hi",
      unsubscribeUrl: "https://vidhilikhit.example/hi/unsubscribe/?t=abc",
      siteUrl: "https://vidhilikhit.example",
      tags,
    });
    expect(email.html).toContain(`href="https://vidhilikhit.example/hi/services/?${query}"`);
    expect(email.html).toContain(`href="https://vidhilikhit.example/en/remedies/?${query}"`);
    expect(email.html).toContain('href="https://youtube.com/@vidhilikhit"');
    expect(email.html).toContain('href="https://vidhilikhit.example/hi/unsubscribe/?t=abc"');
    expect(email.text).toContain("utm_source=email&utm_medium=email&utm_campaign=diwali-offers&utm_id=em-1a2b3c4d");
    // Without tags (the dashboard's preview), links stay as written.
    expect(campaignEmail({ subject: "S", body: "https://vidhilikhit.example/en/", name: "", locale: "en", unsubscribeUrl: "#", siteUrl: "https://vidhilikhit.example" }).html).toContain(
      'href="https://vidhilikhit.example/en/"',
    );
  });

  it("greets someone without a name as a friend, in their language", () => {
    const email = campaignEmail({ subject: "नमस्ते {name}", body: "Hi", name: "", locale: "hi", unsubscribeUrl: "https://x.example/u", siteUrl: "" });
    expect(email.subject).toBe("नमस्ते मित्र");
  });
});
