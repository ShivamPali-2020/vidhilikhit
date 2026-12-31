/**
 * For tests only (never imported by the app): an in-memory stand-in for
 * everything the backend calls - Supabase's REST API and Auth, Razorpay,
 * Google, Resend and Cloudflare's deploy hook - behind one `fetch`. The database part understands the
 * PostgREST filters the backend uses (eq, in, lt, gt), upserts and bulk inserts, and acts like the
 * migrations: confirmed sessions can't overlap (requests may), a booking's price adds up and its
 * offer's limits hold, and `move_booking` only moves from the expected status and can change the
 * time and what a gateway charged.
 */

type Row = Record<string, unknown>;

export const SUPABASE = "https://ref.supabase.co";

/** Tables whose primary key isn't `id` (upserts and `on_conflict` use it). */
const KEYS: Record<string, string[]> = {
  email_subscribers: ["email"],
  email_campaign_sends: ["campaign_id", "email"],
  client_loyalty: ["email"],
  client_badge_overrides: ["email", "kind"],
  client_tag_members: ["tag_id", "email"],
  job_heartbeats: ["name"],
};

/** Only confirmed sessions take a time. */
const TAKES_TIME = ["confirmed"];

let counter = 0;
const nextId = (prefix = "") => `${prefix}${(++counter).toString(16).padStart(8, "0")}-0000-4000-8000-${counter.toString(16).padStart(12, "0")}`;

/** PostgREST filters from a query string, applied to rows. */
const matches = (row: Row, params: URLSearchParams): boolean => {
  for (const [key, raw] of params) {
    if (["select", "order", "limit", "offset", "on_conflict"].includes(key)) continue;
    const [op, ...rest] = raw.split(".");
    const value = rest.join(".");
    const field = row[key];
    if (op === "eq" && String(field) !== value) return false;
    if (op === "neq" && String(field) === value) return false;
    if (op === "is" && value === "null" && field != null) return false;
    if (op === "is" && value === "true" && field !== true) return false;
    if (op === "is" && value === "false" && field !== false) return false;
    if (op === "not" && value === "is.null" && field == null) return false;
    if (op === "in") {
      const list = value.replace(/^\(|\)$/g, "").split(",").map((item) => item.replace(/^"|"$/g, ""));
      if (!list.includes(String(field))) return false;
    }
    if (op === "lt" && !(Date.parse(String(field)) < Date.parse(value))) return false;
    if (op === "gt" && !(Date.parse(String(field)) > Date.parse(value))) return false;
  }
  return true;
};

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** "24 hours", "60 minutes", "7 days" (how the backend passes intervals) in milliseconds. */
const intervalMs = (value: unknown): number => {
  const [amount, unit = ""] = String(value).split(" ");
  return Number(amount) * ({ minutes: 60_000, hours: 3_600_000, days: 86_400_000 }[unit] ?? Number.NaN);
};

/** Everything the fake world holds; tests read and seed it directly. */
export const createWorld = (now: () => number) => {
  const tables: Record<string, Row[]> = {
    bookings: [],
    payments: [],
    refunds: [],
    booking_events: [],
    // The Monday email is off here (most tests' clocks are a Monday morning); the weekly tests turn it on.
    admin_emails: [{ email: "owner@example.com", is_owner: true, notify: null, weekly_email: false, weekly_locale: "en", urgent_push: true }],
    profiles: [],
    google_connection: [],
    availability: [],
    time_off: [],
    site_content: [],
    content_publishes: [],
    session_notes: [],
    team_notes: [],
    reviews: [],
    push_subscriptions: [],
    email_subscribers: [],
    email_campaigns: [],
    email_campaign_sends: [],
    client_loyalty: [],
    client_badge_overrides: [],
    client_tags: [],
    client_tag_members: [],
    payment_settings: [],
    offers: [],
    calendar_settings: [],
    subscription_plans: [],
    client_subscriptions: [],
    subscription_events: [],
    plan_orders: [],
    payment_failures: [],
    payment_followups: [],
    site_visits: [],
    payment_reminders: [],
    job_heartbeats: [],
    insights_alerts_sent: [],
    /** What `insights_weekly()` answers: the first row, else an empty week. */
    insights_weekly: [],
    insights_urgent: [],
  };
  const emails: {
    to: string;
    subject: string;
    key: string;
    html: string;
    text: string;
    from: string;
    headers: Record<string, string>;
    /** Files attached (Resend's shape: the name and the bytes as base64). */
    attachments: { filename: string; content: string }[];
  }[] = [];
  const razorpay: { path: string; body: Record<string, unknown> }[] = [];
  /** Calls to Cashfree's sandbox: method, path, body and headers. */
  const cashfree: { method: string; path: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
  /** Calls counted by `take_rate_limit()`, by key. */
  const rateLimits = new Map<string, { hits: number; resetsAt: number }>();
  /** Calls to PhonePe's sandbox (token included): method, path (after `/apis/pg-sandbox`), body and headers. */
  const phonepe: { method: string; path: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
  /** PhonePe orders made, by our order id: the order as asked. */
  const phonepeOrders: Record<string, Record<string, unknown>> = {};
  /** Supabase Storage: each file's bytes by `<bucket>/<path>`. */
  const storage = new Map<string, Uint8Array>();
  const google: { url: string; body: unknown }[] = [];
  const deployHooks: string[] = [];
  /** IndexNow pings (`api.indexnow.org`), as sent. */
  const indexNow: { host: string; key: string; keyLocation: string; urlList: string[] }[] = [];
  /** Notifications sent to push services (`https://push.example/...`), still encrypted. */
  const pushes: { endpoint: string; headers: Record<string, string>; body: Uint8Array }[] = [];
  const users: Record<string, { id: string; email: string; admin: boolean; owner?: boolean }> = {
    "client-token": { id: "user-client", email: "asha@example.com", admin: false },
    "owner-token": { id: "user-owner", email: "owner@example.com", admin: true, owner: true },
    "team-token": { id: "user-team", email: "helper@example.com", admin: true },
  };
  const settings = {
    /** Busy stretches in the booking calendar (each read back as an event). */
    calendarBusy: [] as { start: string; end: string }[],
    /** The booking calendar's events (ours are added as they're made, and removed as they're deleted). */
    calendarEvents: [] as Record<string, unknown>[],
    /** Other calendars' busy times by id (`freeBusy`); one not listed can't be seen. */
    otherBusy: {} as Record<string, { start: string; end: string }[]>,
    /** What Google's change feed gives next (`events?syncToken=`), and whether the token has expired (410). */
    calendarChanges: [] as Record<string, unknown>[],
    syncExpired: false,
    razorpayDown: false,
    /** The rate limiter's count can't be reached. */
    rateLimitDown: false,
    refundStatus: "processed",
    deployHookStatus: 200,
    /** The website (`https://vidhilikhit.example`): its files by path (`/build-info.json`, `/sitemap.xml`); others are 404. */
    siteFiles: {} as Record<string, string>,
    /** What IndexNow answers (200 or 202 = taken). */
    indexNowStatus: 200,
    emailDown: false,
    /** What the push service answers (410 = the device is gone). */
    pushStatus: 201,
    /** What Razorpay says was attempted against each order (`GET /orders/:id/payments`). */
    orderPayments: {} as Record<string, { id: string; status: string; method?: string; error_description?: string | null; error_reason?: string | null; error_source?: string | null; created_at: number }[]>,
    /** Razorpay's payments by id (`GET /payments/:id`): what a payment was authorized for, and its offers. */
    razorpayPayments: {} as Record<string, Record<string, unknown>>,
    /** What Cashfree says was attempted against each order (`GET /pg/orders/:id/payments`). */
    cashfreePayments: {} as Record<string, Record<string, unknown>[]>,
    /** The state Cashfree gives a new refund. */
    cashfreeRefundStatus: "PENDING",
    /** What PhonePe's order status says, by our order id (an order made but not here: PENDING with no attempts). */
    phonepeStatus: {} as Record<string, Record<string, unknown>>,
    /** The state PhonePe gives a new refund. */
    phonepeRefundState: "PENDING",
    /** How many tokens PhonePe has given (each lasts an hour here). */
    phonepeTokens: 0,
    /** What Resend says last happened to an email (`GET /emails/:id`). */
    resendLastEvent: "delivered",
    /** Brevo's log of what happened to emails (`GET /v3/smtp/statistics/events`), by message id. */
    brevoEvents: [] as { messageId: string; event: string; reason?: string; date: string; email: string; from?: string }[],
  };

  const overlaps = (candidate: Row, ignoreId?: string) =>
    tables.bookings!.some(
      (other) =>
        other.id !== ignoreId &&
        TAKES_TIME.includes(String(other.status)) &&
        Date.parse(String(other.starts_at)) < Date.parse(String(candidate.busy_until)) &&
        Date.parse(String(other.busy_until)) > Date.parse(String(candidate.starts_at)),
    );

  /** `check_offer_limits()`: the offer runs, and has uses left in all and for this client. */
  const offerProblem = (row: Row): string | null => {
    const offer = tables.offers!.find((item) => item.id === row.offer_id);
    const at = now();
    if (!offer || offer.paused || offer.archived_at || Date.parse(String(offer.starts_at)) > at || (offer.ends_at && Date.parse(String(offer.ends_at)) <= at)) return "offer_not_live";
    const using = tables.bookings!.filter(
      (other) =>
        other.offer_id === offer.id &&
        (["awaiting_approval", "confirmed", "completed", "no_show"].includes(String(other.status)) ||
          (other.status === "held" && Date.parse(String(other.hold_expires_at)) > at)),
    );
    if (offer.max_uses != null && using.length >= Number(offer.max_uses)) return "offer_used_up";
    if (offer.per_client != null && using.filter((other) => other.contact_email === row.contact_email).length >= Number(offer.per_client)) return "offer_already_used";
    return null;
  };

  const HOLDS_CREDIT = ["awaiting_approval", "confirmed", "completed", "no_show"];

  /** `subscription_line_counts()`: a line's credits as given, the team's changes, and what bookings hold. */
  const lineCounts = (subscription: Row, lineId: string) => {
    const line = ((subscription.snapshot as { lines?: Row[] } | undefined)?.lines ?? []).find((item) => item.id === lineId);
    const holding = tables.bookings!.filter((row) => row.subscription_id === subscription.id && row.subscription_line === lineId);
    return {
      line,
      credits: Number(line?.credits ?? 0),
      adjusted: tables.subscription_events!.filter((event) => event.subscription_id === subscription.id && event.kind === "adjusted" && event.line_id === lineId).reduce((sum, event) => sum + Number(event.credits), 0),
      waiting: holding.filter((row) => row.status === "awaiting_approval").length,
      used: holding.filter((row) => ["confirmed", "completed", "no_show"].includes(String(row.status))).length,
    };
  };

  /** `check_subscription_credit()`: the plan runs, is the client's, covers this consultation on that line, and has a credit left. */
  const creditProblem = (row: Row): string | null => {
    if (!HOLDS_CREDIT.includes(String(row.status))) return null;
    const subscription = tables.client_subscriptions!.find((item) => item.id === row.subscription_id);
    if (!subscription || subscription.status !== "active") return "plan_not_active";
    if (subscription.email !== String(row.contact_email).toLowerCase()) return "plan_not_yours";
    const start = Date.parse(String(row.starts_at));
    if (start < Date.parse(String(subscription.starts_at)) || start >= Date.parse(String(subscription.ends_at))) return "plan_outside_dates";
    const counts = lineCounts(subscription, String(row.subscription_line));
    if (!counts.line || !(counts.line.services as string[]).includes(String(row.service_slug))) return "plan_not_for_this";
    return counts.credits + counts.adjusted - counts.waiting - counts.used < 1 ? "plan_used_up" : null;
  };

  /**
   * `20261219090000_manual_refunds.sql`: a refund's booking is its payment's,
   * and what's owed, on its way and refunded never passes what was paid
   * (`check_refund_total()`); null when it fits, else the database's refusal.
   */
  const refundTooMuch = (row: Row, ignoreId?: unknown): Response | null => {
    if (row.status === "failed" || row.reason === "released") return null;
    const counted = (other: Row) => other.id !== ignoreId && ["owed", "pending", "processed"].includes(String(other.status)) && other.reason !== "released";
    const others = row.payment_id
      ? tables.refunds!.filter((other) => other.payment_id === row.payment_id && counted(other))
      : row.booking_id
        ? tables.refunds!.filter((other) => other.booking_id === row.booking_id && !other.payment_id && counted(other))
        : tables.refunds!.filter((other) => other.subscription_id === row.subscription_id && counted(other));
    const paid = row.payment_id
      ? Number(tables.payments!.find((payment) => payment.id === row.payment_id)?.amount_paise ?? 0)
      : row.booking_id
        ? Number(tables.bookings!.find((booking) => booking.id === row.booking_id)?.amount_paise ?? 0)
        : Number(tables.client_subscriptions!.find((plan) => plan.id === row.subscription_id)?.amount_paise ?? 0);
    const total = others.reduce((sum, other) => sum + Number(other.amount_paise), 0) + Number(row.amount_paise);
    return total > paid ? json({ code: "P0001", message: "refund_too_much" }, 400) : null;
  };

  const insertRefund = (body: Row) => {
    const payment = body.payment_id ? tables.payments!.find((row) => row.id === body.payment_id) : undefined;
    const row: Row = {
      id: nextId(),
      created_at: new Date(now()).toISOString(),
      booking_id: payment?.booking_id ?? null,
      subscription_id: null,
      provider_refund_id: null,
      status: "pending",
      reason: "",
      by_hand: false,
      via: null,
      reference: null,
      refunded_on: null,
      note: null,
      owed_paise: 0,
      by_user: null,
      by_name: null,
      replaced_by_hand: false,
      ...body,
    };
    const refused = refundTooMuch(row);
    if (refused) return refused;
    tables.refunds!.push(row);
    return json([row], 201);
  };

  const insertBooking = (body: Row) => {
    const row: Row = {
      id: nextId(),
      reference: `VL-TEST${counter}`,
      meet_url: null,
      confirm_by: null,
      calendar_event_id: null,
      made_by: null,
      paid_by: "online",
      list_price_paise: null,
      offer_id: null,
      offer_label: null,
      offer_discount_paise: 0,
      gateway_discount_paise: 0,
      gateway_offer: null,
      offer_details: null,
      gateway_offer_details: null,
      created_at: new Date(now()).toISOString(),
      ...body,
    };
    row.busy_until = new Date(Date.parse(String(row.ends_at)) + Number(row.gap_minutes ?? 0) * 60_000).toISOString();
    if (TAKES_TIME.includes(String(row.status)) && overlaps(row)) return json({ code: "23P01", message: "bookings_no_overlap" }, 409);
    if (row.list_price_paise != null && Number(row.amount_paise) !== Number(row.list_price_paise) - Number(row.offer_discount_paise) - Number(row.gateway_discount_paise)) {
      return json({ code: "23514", message: 'new row for relation "bookings" violates check constraint "bookings_price_adds_up"' }, 400);
    }
    const problem = row.offer_id ? offerProblem(row) : row.subscription_id ? creditProblem(row) : null;
    if (problem) return json({ code: "P0001", message: problem }, 400);
    tables.bookings!.push(row);
    return json([row], 201);
  };

  /**
   * Sign-in accounts the backend made or changed through Supabase Auth's admin
   * API. A new one gets its profile as the database's `handle_new_user` makes
   * it. A profile a test added directly counts as an account its client has
   * signed in to.
   */
  const authAccounts: { id: string; email: string; last_sign_in_at: string | null }[] = [];
  const authAdminCall = (method: string, rest: string, rawBody: string | undefined): Response => {
    const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    const id = decodeURIComponent(rest.replace(/^\//, ""));
    const emailTaken = (email: string) => tables.profiles!.some((row) => row.email === email);
    const exists = () => json({ code: 422, error_code: "email_exists", msg: "A user with this email address has already been registered" }, 422);
    if (method === "POST" && !id) {
      const email = String(body.email).toLowerCase();
      if (emailTaken(email)) return exists();
      const meta = (body.user_metadata ?? {}) as Record<string, unknown>;
      const account = { id: nextId(), email, last_sign_in_at: null };
      authAccounts.push(account);
      tables.profiles!.push({
        id: account.id,
        email,
        full_name: String(meta.full_name ?? meta.name ?? ""),
        phone: "",
        locale: ["en", "hi", "mr"].includes(String(meta.locale)) ? meta.locale : "en",
        gender: null,
        birth_details: null,
        added_by: null,
        added_by_name: null,
        added_at: null,
        created_at: new Date(now()).toISOString(),
      });
      return json(account);
    }
    const profile = tables.profiles!.find((row) => row.id === id);
    const account = authAccounts.find((row) => row.id === id) ?? (profile ? { id, email: String(profile.email), last_sign_in_at: "2026-01-01T00:00:00.000Z" } : undefined);
    if (!account) return json({ code: 404, error_code: "user_not_found", msg: "User not found" }, 404);
    if (method === "GET") return json(account);
    if (method === "PUT") {
      const email = String(body.email).toLowerCase();
      if (email !== account.email && emailTaken(email)) return exists();
      account.email = email;
      if (profile) profile.email = email;
      return json(account);
    }
    if (method === "DELETE") {
      authAccounts.splice(authAccounts.indexOf(account), 1);
      tables.profiles = tables.profiles!.filter((row) => row.id !== id);
      return json({});
    }
    throw new Error(`unexpected auth admin ${method} ${rest}`);
  };

  /** Storage's object routes: download, list a folder, delete (the secret key only, as the backend calls them). */
  const storageCall = (method: string, rest: string, rawBody: string | undefined) => {
    if (method === "GET") {
      const bytes = storage.get(rest);
      return bytes ? new Response(bytes.slice(), { status: 200 }) : json({ statusCode: "404", error: "not_found", message: "Object not found" }, 400);
    }
    if (method === "POST" && rest.startsWith("list/")) {
      const bucket = rest.slice("list/".length);
      const prefix = String((JSON.parse(rawBody ?? "{}") as { prefix?: string }).prefix ?? "").replace(/\/$/, "");
      const inside = [...storage.keys()].filter((key) => key.startsWith(`${bucket}/`)).map((key) => key.slice(bucket.length + 1));
      const under = prefix ? inside.filter((path) => path.startsWith(`${prefix}/`)).map((path) => path.slice(prefix.length + 1)) : inside;
      const files = under.filter((path) => !path.includes("/")).map((name) => ({ name, id: `id-${name}` }));
      const folders = [...new Set(under.filter((path) => path.includes("/")).map((path) => path.split("/")[0] ?? ""))].map((name) => ({ name, id: null }));
      return json([...folders, ...files]);
    }
    if (method === "DELETE") {
      const bucket = rest;
      for (const path of (JSON.parse(rawBody ?? "{}") as { prefixes?: string[] }).prefixes ?? []) storage.delete(`${bucket}/${path}`);
      return json([]);
    }
    return json({ message: "unexpected storage call" }, 400);
  };

  const rpc = (name: string, args: Row) => {
    // `take_rate_limit()` (`20270110090000_rate_limits.sql`).
    if (name === "take_rate_limit") {
      if (settings.rateLimitDown) return json({ message: "down" }, 500);
      const [keys, limits, seconds] = [args.p_keys as string[], args.p_limits as number[], args.p_seconds as number[]];
      for (const [index, key] of keys.entries()) {
        const kept = rateLimits.get(key);
        const row = kept && kept.resetsAt > now() ? kept : { hits: 0, resetsAt: now() + seconds[index]! * 1000 };
        row.hits += 1;
        rateLimits.set(key, row);
        if (row.hits > limits[index]!) return json(Math.max(1, Math.ceil((row.resetsAt - now()) / 1000)));
      }
      return json(0);
    }
    // Insights (`20261218090000_insights.sql`): each failed try once; follow-ups claimed once; visits as called.
    if (name === "note_payment_failure") {
      const provider = String(args.p_provider ?? "");
      if (tables.payment_failures!.some((row) => row.provider === provider && row.attempt === args.p_attempt)) return json(false);
      tables.payment_failures!.push({
        id: nextId(),
        at: new Date(now()).toISOString(),
        kind: args.p_kind,
        booking_id: args.p_booking ?? null,
        plan_order_id: args.p_order ?? null,
        email: String(args.p_email).toLowerCase(),
        provider,
        attempt: args.p_attempt,
        method: args.p_method ?? null,
        code: args.p_code ?? null,
        reason: args.p_reason ?? null,
        source: args.p_source ?? null,
        category: args.p_category,
        amount_paise: args.p_amount ?? null,
      });
      return json(true);
    }
    if (name === "claim_payment_followups") {
      const groups = new Map<string, Row[]>();
      for (const row of tables.payment_failures!) {
        const key = `${String(row.booking_id ?? "")}|${String(row.plan_order_id ?? "")}`;
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      const claimed: Row[] = [];
      for (const rows of groups.values()) {
        const last = rows.reduce((a, b) => (Date.parse(String(a.at)) >= Date.parse(String(b.at)) ? a : b));
        const at = Date.parse(String(last.at));
        if (at > now() - 3_600_000 || at < now() - 2 * 86_400_000) continue;
        const taken = tables.payment_followups!.some(
          (row) => (last.booking_id && row.booking_id === last.booking_id) || (last.plan_order_id && row.plan_order_id === last.plan_order_id),
        );
        if (taken) continue;
        tables.payment_followups!.push({ booking_id: last.booking_id, plan_order_id: last.plan_order_id, sent_at: new Date(now()).toISOString(), outcome: "claimed" });
        claimed.push({
          booking_id: last.booking_id,
          plan_order_id: last.plan_order_id,
          email: last.email,
          tries: rows.length,
          last_at: last.at,
          last_kind: last.kind,
          last_category: last.category,
          last_reason: last.reason,
        });
      }
      return json(claimed);
    }
    if (name === "mark_payment_followup") {
      for (const row of tables.payment_followups!) {
        if ((args.p_booking && row.booking_id === args.p_booking) || (args.p_order && row.plan_order_id === args.p_order)) row.outcome = args.p_outcome;
      }
      return json(null);
    }
    if (name === "tidy_insights") return json(0);
    if (name === "payment_trouble_of") {
      const tries = tables.payment_failures!.filter((row) => (row.booking_id ?? null) === (args.p_booking ?? null) && (row.plan_order_id ?? null) === (args.p_order ?? null));
      const last = tries.at(-1);
      return json(last ? [{ email: last.email, tries: tries.length, last_category: last.category, last_reason: last.reason ?? null }] : []);
    }
    if (name === "record_visit_events") {
      tables.site_visits!.push({ ...args });
      return json(true);
    }
    if (name === "visit_left") {
      tables.visits_left = [...(tables.visits_left ?? []), { ...args }];
      return json(true);
    }
    if (name === "visit_seen") {
      tables.visits_seen = [...(tables.visits_seen ?? []), { ...args }];
      return json(true);
    }
    if (name === "visit_by_ref") {
      // As in SQL: the whole code, or an older 4-character one as the start of today's.
      const ref = String(args.p_ref ?? "").trim().toUpperCase();
      const visit = [...tables.site_visits!].reverse().find((row) => row.p_ref === ref || (ref.length === 7 && String(row.p_ref).startsWith(ref)));
      return json(visit ? { visit: visit.p_visit, visitor: visit.p_visitor, ref: visit.p_ref, source: visit.p_source } : null);
    }
    if (name === "expire_stale_holds") {
      let count = 0;
      for (const row of tables.bookings!) {
        if (row.status === "held" && row.hold_expires_at && Date.parse(String(row.hold_expires_at)) < now()) {
          row.status = "expired";
          row.hold_expires_at = null;
          count += 1;
        }
      }
      return json(count);
    }
    if (name === "complete_past_bookings") return json(0);
    if (name === "claim_reminders") {
      const before = intervalMs(args.p_before);
      const ahead = intervalMs(args.p_min_ahead);
      const due = tables.bookings!.filter((row) => {
        const start = Date.parse(String(row.starts_at));
        const informed = tables.booking_events!.some(
          (event) =>
            event.booking_id === row.id && ["confirmed", "confirmed_new_time", "rescheduled"].includes(String(event.kind)) && Date.parse(String(event.created_at)) > start - before,
        );
        return row.status === "confirmed" && start > now() + ahead && start <= now() + before && row.reminded_for !== row.starts_at && !informed;
      });
      for (const row of due) row.reminded_for = row.starts_at;
      return json(due);
    }
    if (name === "claim_review_requests") {
      const after = intervalMs(args.p_after);
      const within = intervalMs(args.p_within);
      const quiet = intervalMs(args.p_quiet);
      const seen = new Set<string>();
      const due = tables
        .bookings!.filter((row) => {
          const end = Date.parse(String(row.ends_at));
          const reviewed = tables.reviews!.some((review) => review.booking_id === row.id || review.email === row.contact_email);
          const askedLately = tables.bookings!.some((other) => other.contact_email === row.contact_email && other.review_asked_at && Date.parse(String(other.review_asked_at)) > now() - quiet);
          return row.status === "completed" && !row.review_asked_at && end <= now() - after && end > now() - within && !reviewed && !askedLately;
        })
        .sort((a, b) => Date.parse(String(b.ends_at)) - Date.parse(String(a.ends_at)))
        .filter((row) => !seen.has(String(row.contact_email)) && Boolean(seen.add(String(row.contact_email))));
      for (const row of due) row.review_asked_at = new Date(now()).toISOString();
      return json(due);
    }
    if (name === "mark_session_notes_shared") {
      const note = tables.session_notes!.find((row) => row.booking_id === args.p_booking);
      if (!note) return json(null);
      note.shared_at = new Date(now()).toISOString();
      note.files = [...((note.files as unknown[] | undefined) ?? []), ...((args.p_files as unknown[] | undefined) ?? [])];
      return json(note.files);
    }
    if (name === "publish_content") {
      const moment = new Date(now()).toISOString();
      const keys = tables
        .site_content!.filter((row) => JSON.stringify(row.draft ?? {}) !== JSON.stringify(row.published ?? {}))
        .map((row) => {
          row.published = row.draft;
          row.published_at = moment;
          return String(row.key);
        })
        .sort();
      tables.content_publishes!.push({ published_at: moment, published_by: args.p_by, keys });
      return json([{ published_at: moment, keys }]);
    }
    if (name === "move_booking") {
      const row = tables.bookings!.find((booking) => booking.id === args.p_id);
      if (!row || !(args.p_from as string[]).includes(String(row.status))) return json([]);
      const to = String(args.p_to);
      const patch = (args.p_patch ?? {}) as Row;
      const startsAt = String(patch.starts_at ?? row.starts_at);
      const endsAt = String(patch.ends_at ?? row.ends_at);
      const busyUntil = new Date(Date.parse(endsAt) + Number(row.gap_minutes ?? 0) * 60_000).toISOString();
      if (TAKES_TIME.includes(to) && overlaps({ starts_at: startsAt, busy_until: busyUntil }, String(row.id))) {
        return json({ code: "23P01", message: "bookings_no_overlap" }, 409);
      }
      Object.assign(row, { starts_at: new Date(startsAt).toISOString(), ends_at: new Date(endsAt).toISOString(), busy_until: busyUntil });
      tables.booking_events!.push({ booking_id: row.id, kind: args.p_kind, from_status: row.status, to_status: to, note: args.p_note, created_at: new Date(now()).toISOString() });
      row.status = to;
      if (to !== "held") row.hold_expires_at = null;
      row.confirm_by = to === "awaiting_approval" ? (patch.confirm_by ?? row.confirm_by) : null;
      if (patch.meet_url !== undefined) row.meet_url = patch.meet_url ?? row.meet_url;
      if (patch.calendar_event_id !== undefined) row.calendar_event_id = patch.calendar_event_id ?? row.calendar_event_id;
      if (patch.amount_paise != null) row.amount_paise = Number(patch.amount_paise);
      if (patch.gateway_discount_paise != null) row.gateway_discount_paise = Number(patch.gateway_discount_paise);
      if (patch.gateway_offer != null) row.gateway_offer = patch.gateway_offer;
      if (patch.gateway_offer_details && typeof patch.gateway_offer_details === "object") row.gateway_offer_details = patch.gateway_offer_details;
      return json([row]);
    }
    // The database's audience, counts and Loyal (20261107120000_lists_at_scale.sql), worked out the same way here.
    const subscribed = (email: string) => tables.email_subscribers!.find((row) => row.email === email)?.subscribed as boolean | null | undefined;
    const isLoyal = (email: string) => {
      const override = tables.client_loyalty!.find((row) => row.email === email)?.loyal;
      if (override === true || override === false) return override;
      const held = tables.bookings!.filter(
        (row) => row.contact_email === email && (row.status === "completed" || (row.status === "confirmed" && Date.parse(String(row.ends_at)) <= now())),
      ).length;
      return held >= 10;
    };
    if (name === "client_is_loyal") return json(isLoyal(String(args.p_email).trim().toLowerCase()));
    if (name === "campaign_audience_emails") {
      const campaign = tables.email_campaigns!.find((row) => row.id === args.p_campaign);
      if (!campaign) return json([]);
      const everyone = [...new Set([...tables.bookings!.map((row) => String(row.contact_email)), ...tables.email_subscribers!.map((row) => String(row.email)), ...tables.client_loyalty!.map((row) => String(row.email))])];
      const group =
        campaign.audience === "all"
          ? tables.email_subscribers!.map((row) => String(row.email))
          : campaign.audience === "loyal"
            ? everyone.filter(isLoyal)
            : campaign.audience === "tag"
              ? tables.client_tag_members!.filter((row) => row.tag_id === campaign.tag_id).map((row) => String(row.email))
              : ((campaign.chosen as string[] | undefined) ?? []).map((email) => email.trim().toLowerCase()).filter((email) => email.includes("@"));
      const handPicked = campaign.audience === "tag" || campaign.audience === "chosen";
      return json([...new Set(group)].filter((email) => (handPicked ? subscribed(email) !== false : subscribed(email) === true)).sort());
    }
    if (name === "campaign_send_counts") {
      const sends = tables.email_campaign_sends!.filter((row) => row.campaign_id === args.p_campaign);
      const count = (status: string) => sends.filter((row) => row.status === status).length;
      return json([{ queued: count("queued"), sending: count("sending"), sent: count("sent"), failed: count("failed"), skipped: count("skipped"), total: sends.length }]);
    }
    if (name === "offer_use_counts") {
      const email = typeof args.p_email === "string" ? args.p_email.trim().toLowerCase() : null;
      const using = tables.bookings!.filter(
        (row) =>
          (args.p_ids as string[]).includes(String(row.offer_id)) &&
          (["awaiting_approval", "confirmed", "completed", "no_show"].includes(String(row.status)) || (row.status === "held" && Date.parse(String(row.hold_expires_at ?? "")) > now())),
      );
      const ids = [...new Set(using.map((row) => String(row.offer_id)))];
      return json(ids.map((id) => ({ offer_id: id, total: using.filter((row) => row.offer_id === id).length, mine: using.filter((row) => row.offer_id === id && row.contact_email === email).length })));
    }
    if (name === "claim_subscription_notices") {
      const DAY = 86_400_000;
      const out: Row[] = [];
      for (const sub of tables.client_subscriptions!) {
        if (sub.status !== "active") continue;
        const sent = (sub.notices_sent as string[] | undefined) ?? [];
        const starts = Date.parse(String(sub.starts_at));
        const ends = Date.parse(String(sub.ends_at));
        const lead = (ends - starts >= 90 * DAY ? 30 : 7) * DAY;
        const lines = ((sub.snapshot as { lines?: Row[] } | undefined)?.lines ?? []);
        const left = lines.reduce((total, line) => {
          const c = lineCounts(sub, String(line.id));
          return total + Math.max(0, c.credits + c.adjusted - c.waiting - c.used);
        }, 0);
        let notice: string | null = null;
        if (ends <= now() && !sent.includes("ended")) notice = "ended";
        else if (now() >= ends - lead && now() < ends && !sent.includes("ending")) notice = "ending";
        else if (left > 0 && now() >= ends - 20 * DAY && now() < ends - 2 * DAY && !sent.includes("nudge")) notice = "nudge";
        if (!notice) continue;
        sub.notices_sent = [...sent, notice];
        out.push({ id: sub.id, email: sub.email, contact_name: sub.contact_name, locale: sub.locale, snapshot: sub.snapshot, starts_at: sub.starts_at, ends_at: sub.ends_at, notice, credits_left: left });
      }
      return json(out.sort((a, b) => Date.parse(String(a.ends_at)) - Date.parse(String(b.ends_at))).slice(0, Number(args.p_limit ?? 20)));
    }
    if (name === "release_subscription_notice") {
      const sub = tables.client_subscriptions!.find((row) => row.id === args.p_id);
      if (sub) sub.notices_sent = ((sub.notices_sent as string[] | undefined) ?? []).filter((item) => item !== args.p_notice);
      return json(null);
    }
    // Insights' alerts (`20270101090000_insights_alerts.sql`): each claimed once; the week as seeded.
    if (name === "claim_insights_alert") {
      const taken = tables.insights_alerts_sent!.some((row) => row.kind === args.p_kind && row.key === args.p_key);
      if (!taken) tables.insights_alerts_sent!.push({ kind: args.p_kind, key: args.p_key, sent_at: new Date(now()).toISOString() });
      return json(!taken);
    }
    if (name === "release_insights_alert") {
      tables.insights_alerts_sent = tables.insights_alerts_sent!.filter((row) => !(row.kind === args.p_kind && row.key === args.p_key));
      return json(null);
    }
    if (name === "insights_urgent") {
      return json(
        tables.insights_urgent![0] ?? {
          failing: [],
          paid: 0,
          expiring: [],
          quiet: { lastId: null, lastAt: null, keptFrom: null, recent: 0, usualGapHours: null, visitsFrom: null, visitorsSince: 0, daysSince: null, usualVisitors: 0 },
        },
      );
    }
    if (name === "insights_weekly") {
      const zero = { bookings: 0, money: 0, visitors: 0, newClients: 0 };
      return json(
        tables.insights_weekly![0] ?? {
          exact: true,
          now: zero,
          before: zero,
          best: { bookings: false, money: false },
          sources: [],
          offers: [],
          failures: { week: 0, usual: 0 },
          drifting: { now: 0, before: 0 },
          todo: { requests: 0, refunds: 0, interested: 0, ending: 0, drifting: 0 },
        },
      );
    }
    if (name === "subscription_line_table") {
      const ids = args.p_ids as string[];
      return json(
        tables.client_subscriptions!.filter((row) => ids.includes(String(row.id))).flatMap((subscription) =>
          ((subscription.snapshot as { lines?: Row[] } | undefined)?.lines ?? []).map((line) => {
            const counts = lineCounts(subscription, String(line.id));
            return { subscription_id: subscription.id, line_id: line.id, services: line.services, credits: counts.credits, adjusted: counts.adjusted, waiting: counts.waiting, used: counts.used };
          }),
        ),
      );
    }
    throw new Error(`unexpected rpc ${name}`);
  };

  const rest = (method: string, url: URL, body: unknown, prefer: string | null) => {
    const table = url.pathname.replace("/rest/v1/", "");
    if (table.startsWith("rpc/")) return rpc(table.slice(4), (body ?? {}) as Row);
    const rows = tables[table];
    if (!rows) throw new Error(`unexpected table ${table}`);
    const found = rows.filter((row) => matches(row, url.searchParams));
    if (method === "GET") {
      // A page, as `selectAll` asks for them (at most `limit` rows after `offset`).
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : found.length;
      return json(found.slice(offset, offset + limit));
    }
    if (method === "POST") {
      if (table === "bookings") return insertBooking(body as Row);
      if (table === "refunds") return insertRefund(body as Row);
      const key = url.searchParams.get("on_conflict")?.split(",") ?? KEYS[table] ?? ["id"];
      const same = (a: Row, b: Row) => key.every((column) => a[column] === b[column]);
      if (prefer?.includes("merge-duplicates")) {
        const existing = rows.find((row) => same(row, body as Row));
        if (existing) Object.assign(existing, body);
        else rows.push({ ...(table === "email_subscribers" ? { token: crypto.randomUUID() } : {}), ...(body as Row) });
        return new Response(null, { status: 201 });
      }
      const created: Row[] = [];
      for (const item of Array.isArray(body) ? (body as Row[]) : [body as Row]) {
        if (prefer?.includes("ignore-duplicates") && rows.some((row) => same(row, item))) continue;
        const row = {
          id: nextId(),
          created_at: new Date(now()).toISOString(),
          refunded_paise: 0,
          ...(table === "payment_reminders" ? { at: new Date(now()).toISOString() } : {}),
          ...(table === "email_campaign_sends" ? { status: "queued" } : {}),
          ...(table === "email_subscribers" ? { token: crypto.randomUUID() } : {}),
          ...item,
        };
        rows.push(row);
        created.push(row);
      }
      return json(created, 201);
    }
    if (method === "PATCH") {
      if (table === "refunds") {
        for (const row of found) {
          const refused = "amount_paise" in (body as Row) || "status" in (body as Row) ? refundTooMuch({ ...row, ...(body as Row) }, row.id) : null;
          if (refused) return refused;
        }
      }
      for (const row of found) Object.assign(row, body);
      return json(found);
    }
    if (method === "DELETE") {
      tables[table] = rows.filter((row) => !found.includes(row));
      return new Response(null, { status: 204 });
    }
    throw new Error(`unexpected ${method} ${table}`);
  };

  const fetcher = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    const rawBody = typeof init?.body === "string" ? init.body : init?.body instanceof URLSearchParams ? init.body.toString() : undefined;

    if (url.origin === SUPABASE) {
      const token = headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      if (url.pathname.startsWith("/auth/v1/admin/users")) return authAdminCall(method, url.pathname.slice("/auth/v1/admin/users".length), rawBody);
      if (url.pathname === "/auth/v1/user") {
        const user = users[token];
        return user ? json({ id: user.id, email: user.email }) : json({}, 401);
      }
      if (url.pathname === "/rest/v1/rpc/is_admin") return json(users[token]?.admin === true);
      if (url.pathname === "/rest/v1/rpc/my_role") return json(users[token]?.owner ? "owner" : users[token]?.admin ? "admin" : "client");
      if (url.pathname.startsWith("/storage/v1/object/")) return storageCall(method, decodeURIComponent(url.pathname.slice("/storage/v1/object/".length)), rawBody);
      return rest(method, url, rawBody ? JSON.parse(rawBody) : undefined, headers.get("Prefer"));
    }

    if (url.origin === "https://api.razorpay.com") {
      const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
      razorpay.push({ path: url.pathname, body });
      if (settings.razorpayDown) return json({ error: { code: "SERVER_ERROR", description: "down" } }, 500);
      if (url.pathname === "/v1/orders") return json({ id: `order_TEST${counter + 1}AB`, amount: body.amount, currency: "INR", status: "created" });
      if (method === "GET" && url.pathname.endsWith("/payments")) return json({ entity: "collection", items: settings.orderPayments[url.pathname.split("/")[3] ?? ""] ?? [] });
      if (method === "GET" && /^\/v1\/payments\/[^/]+$/.test(url.pathname)) {
        const id = url.pathname.split("/")[3] ?? "";
        return json({ id, entity: "payment", status: "authorized", method: "upi", ...settings.razorpayPayments[id] });
      }
      if (url.pathname.endsWith("/capture")) return json({ id: url.pathname.split("/")[3], status: "captured", amount: body.amount });
      if (url.pathname.endsWith("/refund")) return json({ id: `rfnd_TEST${++counter}AB`, status: settings.refundStatus, amount: body.amount });
    }

    if (url.origin === "https://sandbox.cashfree.com" && url.pathname.startsWith("/pg/")) {
      const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
      cashfree.push({ method, path: url.pathname, body, headers: Object.fromEntries(headers.entries()) });
      if (headers.get("x-client-secret") !== "cashfree-secret") return json({ message: "authentication Failed", code: "request_failed", type: "authentication_error" }, 401);
      const [, , , orderId, part] = url.pathname.split("/");
      if (method === "POST" && url.pathname === "/pg/orders") {
        return json({ cf_order_id: String(++counter), order_id: body.order_id, order_amount: body.order_amount, order_status: "ACTIVE", payment_session_id: `session_${String(body.order_id)}` });
      }
      if (method === "GET" && orderId && !part) return json({ order_id: orderId, order_status: "ACTIVE", payment_session_id: `session_${orderId}` });
      if (method === "GET" && part === "payments") return json(settings.cashfreePayments[orderId ?? ""] ?? []);
      if (method === "POST" && part === "refunds") {
        const paid = (settings.cashfreePayments[orderId ?? ""] ?? []).find((payment) => payment.payment_status === "SUCCESS");
        return json({ cf_refund_id: String(++counter), cf_payment_id: paid?.cf_payment_id ?? null, refund_id: body.refund_id, order_id: orderId, refund_amount: body.refund_amount, refund_status: settings.cashfreeRefundStatus });
      }
    }

    if (url.origin === "https://api-preprod.phonepe.com" && url.pathname.startsWith("/apis/pg-sandbox/")) {
      const path = url.pathname.slice("/apis/pg-sandbox".length);
      const body = !rawBody ? {} : path === "/v1/oauth/token" ? Object.fromEntries(new URLSearchParams(rawBody)) : (JSON.parse(rawBody) as Record<string, unknown>);
      phonepe.push({ method, path: `${path}${url.search}`, body, headers: Object.fromEntries(headers.entries()) });
      if (path === "/v1/oauth/token") {
        if (body.client_secret !== "phonepe-secret" || body.grant_type !== "client_credentials") return json({ code: "INVALID_CLIENT", message: "Client authentication failed" }, 400);
        settings.phonepeTokens += 1;
        return json({ access_token: `pp-token-${settings.phonepeTokens}`, token_type: "O-Bearer", issued_at: Math.floor(now() / 1000), expires_at: Math.floor(now() / 1000) + 3600 });
      }
      if (!/^O-Bearer pp-token-\d+$/.test(headers.get("authorization") ?? "")) return json({ code: "UNAUTHORIZED", message: "Unauthorized" }, 401);
      if (method === "POST" && path === "/checkout/v2/pay") {
        const id = String(body.merchantOrderId);
        if (phonepeOrders[id]) return json({ code: "BAD_REQUEST", message: "Duplicate merchant order id" }, 400);
        phonepeOrders[id] = body;
        return json({ orderId: `OMO${++counter}`, state: "PENDING", expireAt: now() + Number(body.expireAfter) * 1000, redirectUrl: `https://mercury-uat.phonepe.com/transact/uat_v2?token=${id}` });
      }
      const status = /^\/checkout\/v2\/order\/([^/]+)\/status$/.exec(path);
      if (method === "GET" && status) {
        const id = status[1] ?? "";
        if (settings.phonepeStatus[id]) return json({ orderId: `OMO-${id}`, amount: phonepeOrders[id]?.amount ?? 0, ...settings.phonepeStatus[id] });
        if (phonepeOrders[id]) return json({ orderId: `OMO-${id}`, state: "PENDING", amount: phonepeOrders[id]?.amount, paymentDetails: [] });
        return json({ code: "INVALID_MERCHANT_ORDER_ID", message: "No entry found for given merchant order id" }, 400);
      }
      if (method === "POST" && path === "/payments/v2/refund") {
        return json({ refundId: `OMR${++counter}`, amount: body.amount, state: settings.phonepeRefundState });
      }
    }

    if (url.origin === "https://push.example") {
      const body = init?.body instanceof Uint8Array ? init.body : new Uint8Array(0);
      pushes.push({ endpoint: url.toString(), headers: Object.fromEntries(headers.entries()), body });
      return new Response(null, { status: settings.pushStatus });
    }

    if (url.origin === "https://api.cloudflare.com" && url.pathname.includes("/deploy_hooks/")) {
      deployHooks.push(url.toString());
      return json({ success: settings.deployHookStatus === 200 }, settings.deployHookStatus);
    }

    if (url.origin === "https://vidhilikhit.example" && method === "GET") {
      const file = settings.siteFiles[url.pathname];
      return file === undefined ? new Response("Not found", { status: 404 }) : new Response(file, { status: 200 });
    }

    if (url.origin === "https://api.indexnow.org") {
      indexNow.push(JSON.parse(rawBody ?? "{}") as (typeof indexNow)[number]);
      return new Response(null, { status: settings.indexNowStatus });
    }

    if (url.origin === "https://api.brevo.com") {
      if (method === "GET" && url.pathname === "/v3/smtp/statistics/events") {
        const id = url.searchParams.get("messageId");
        return json({ events: settings.brevoEvents.filter((event) => !id || event.messageId === id) });
      }
      if (settings.emailDown) return json({ code: "unauthorized", message: "Key not found" }, 401);
      const body = JSON.parse(rawBody ?? "{}") as {
        sender: { name?: string; email: string };
        to: { email: string }[];
        subject: string;
        htmlContent: string;
        textContent: string;
        tags?: string[];
        headers?: Record<string, string>;
        attachment?: { name: string; content: string }[];
      };
      emails.push({
        to: body.to[0]?.email ?? "",
        subject: body.subject,
        key: body.tags?.[0] ?? "",
        html: body.htmlContent,
        text: body.textContent,
        from: body.sender.name ? `${body.sender.name} <${body.sender.email}>` : body.sender.email,
        headers: body.headers ?? {},
        attachments: (body.attachment ?? []).map((file) => ({ filename: file.name, content: file.content })),
      });
      return json({ messageId: `<20261106.${emails.length}@smtp-relay.mailin.fr>` }, 201);
    }

    if (url.origin === "https://api.resend.com") {
      if (method === "GET" && url.pathname.startsWith("/emails/")) return json({ id: url.pathname.split("/")[2], last_event: settings.resendLastEvent, created_at: new Date(now()).toISOString() });
      if (settings.emailDown) return json({ message: "down" }, 500);
      const body = JSON.parse(rawBody ?? "{}") as {
        from: string;
        to: string[];
        subject: string;
        html: string;
        text: string;
        headers?: Record<string, string>;
        attachments?: { filename: string; content: string }[];
      };
      emails.push({
        to: body.to[0] ?? "",
        subject: body.subject,
        key: headers.get("Idempotency-Key") ?? "",
        html: body.html,
        text: body.text,
        from: body.from,
        headers: body.headers ?? {},
        attachments: body.attachments ?? [],
      });
      return json({ id: `re_${emails.length}` });
    }

    if (url.origin === "https://oauth2.googleapis.com") {
      google.push({ url: url.toString(), body: rawBody });
      if (url.pathname === "/token") {
        const params = new URLSearchParams(rawBody);
        const claims = btoa(JSON.stringify({ email: "calendar@example.com" })).replace(/=+$/, "");
        return json({
          access_token: "google-access",
          expires_in: 3600,
          refresh_token: params.get("grant_type") === "authorization_code" ? "google-refresh" : undefined,
          id_token: `x.${claims}.y`,
          scope: "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy",
        });
      }
      return new Response(null, { status: 200 });
    }

    if (url.origin === "https://www.googleapis.com") {
      google.push({ url: url.toString(), body: rawBody ? JSON.parse(rawBody) : undefined });
      if (url.pathname.endsWith("/freeBusy")) {
        const items = (JSON.parse(rawBody ?? "{}") as { items?: { id: string }[] }).items ?? [];
        return json({
          calendars: Object.fromEntries(items.map(({ id }) => [id, settings.otherBusy[id] ? { busy: settings.otherBusy[id] } : { errors: [{ domain: "global", reason: "notFound" }] }])),
        });
      }
      if (method === "GET" && url.pathname.endsWith("/events")) {
        if (url.searchParams.has("showDeleted")) {
          if (settings.syncExpired && url.searchParams.has("syncToken")) return json({ error: { code: 410 } }, 410);
          const items = settings.calendarChanges;
          settings.calendarChanges = [];
          return json({ items, nextSyncToken: `sync-${google.length}` });
        }
        const busy = settings.calendarBusy.map((interval, index) => ({ id: `busy-${index}`, summary: "Busy", start: { dateTime: interval.start }, end: { dateTime: interval.end } }));
        return json({ items: [...busy, ...settings.calendarEvents] });
      }
      if (method === "POST" && url.pathname.endsWith("/events")) {
        if (url.searchParams.has("conferenceDataVersion")) return json({ id: "event-1", hangoutLink: "https://meet.google.com/abc-defg-hij" });
        const event = { ...(JSON.parse(rawBody ?? "{}") as Record<string, unknown>), id: `gcal-${google.length}`, htmlLink: `https://calendar.google.com/event?eid=${google.length}` };
        settings.calendarEvents.push(event);
        return json(event);
      }
      const eventId = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
      if (method === "GET" && url.pathname.includes("/events/")) {
        const event = settings.calendarEvents.find((item) => item.id === eventId);
        return event ? json(event) : json({ error: { code: 404 } }, 404);
      }
      if (method === "PATCH" && url.pathname.includes("/events/")) {
        // Adding a Meet to an event that has none.
        if (url.searchParams.has("conferenceDataVersion")) return json({ id: eventId, hangoutLink: "https://meet.google.com/new-meet-lnk" });
        // A new time or title: kept on the stored event, if it's one.
        const index = settings.calendarEvents.findIndex((item) => item.id === eventId);
        if (index < 0) return json({ id: eventId });
        settings.calendarEvents[index] = { ...settings.calendarEvents[index], ...(JSON.parse(rawBody ?? "{}") as Record<string, unknown>) };
        return json(settings.calendarEvents[index]);
      }
      if (method === "DELETE") {
        settings.calendarEvents = settings.calendarEvents.filter((item) => item.id !== eventId);
        return new Response(null, { status: 204 });
      }
    }

    throw new Error(`unexpected fetch ${method} ${url}`);
  };

  return { tables, emails, razorpay, cashfree, phonepe, phonepeOrders, rateLimits, google, deployHooks, indexNow, pushes, users, settings, storage, authAccounts, fetcher: fetcher as typeof fetch };
};
