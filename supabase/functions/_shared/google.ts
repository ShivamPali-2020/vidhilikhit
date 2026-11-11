import type { BusyInterval } from "../../../src/lib/booking-rules/slots.ts";
import type { GoogleBlock, GoogleBlockKind } from "../../../src/types/calendar.ts";
import { base64Url, decryptText, encryptText, fromBase64Url, hmacHex, safeEqual } from "./crypto.ts";
import type { BackendEnv } from "./env.ts";
import type { Fetch } from "./http.ts";
import type { Db } from "./supabase.ts";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CALENDAR = "https://www.googleapis.com/calendar/v3";

/** Make events and read busy times; `openid email` tells us which account connected. */
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
] as const;

/** Where Google sends the owner back (must match the OAuth client's redirect URI). */
export const googleRedirectUri = (env: BackendEnv) => `${env.supabaseUrl}/functions/v1/api/google/callback`;

/** What the connect step carries through Google: who started it and where to return. */
export type ConnectState = { userId: string; returnTo: string; expires: number };

const stateKey = (env: BackendEnv) => `google-connect-state:${env.googleTokenKey}`;

/** Signs the connect state, so the callback knows it started here (and recently). */
export const signState = async (env: BackendEnv, state: ConnectState): Promise<string> => {
  const payload = base64Url(JSON.stringify(state));
  return `${payload}.${await hmacHex(stateKey(env), payload)}`;
};

/** The state if its signature is right and it hasn't expired; otherwise null. */
export const readState = async (env: BackendEnv, signed: string, now: number): Promise<ConnectState | null> => {
  const [payload, signature] = signed.split(".");
  if (!payload || !signature || !safeEqual(await hmacHex(stateKey(env), payload), signature)) return null;
  try {
    const state = JSON.parse(fromBase64Url(payload)) as ConnectState;
    return state.expires > now ? state : null;
  } catch {
    return null;
  }
};

type ConnectionRow = { email: string; refresh_token: string; connected_at: string };

// An access token lasts an hour; one is kept per running function instance.
let cachedAccess: { token: string; expires: number; refresh: string } | null = null;

/** A Google Calendar event with a Meet link, as created for a confirmed booking. */
export type MeetEvent = { eventId: string; meetUrl: string | null };

/** An event as Google's API gives it (the parts we read). */
export type GoogleEvent = {
  id: string;
  status?: "confirmed" | "tentative" | "cancelled";
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  transparency?: "opaque" | "transparent";
  extendedProperties?: { private?: Record<string, string> };
  attendees?: { self?: boolean; responseStatus?: string }[];
  htmlLink?: string;
};

/** Marks our own events (`extendedProperties.private.vidhilikhit`): a session, a waiting request, a busy event made in the dashboard. */
type OwnMark = "session" | "request" | "busy";

/** An event titled "Available…" (or "उपलब्ध…") opens booking times. */
const AVAILABLE = /^\s*(available|उपलब्ध)/iu;

/** All-day events run midnight to midnight, India time (the business's day). */
const IST = "+05:30";

/** An event's start or end as an instant (an all-day date at midnight IST). */
const instantOf = (point: { dateTime?: string; date?: string } | undefined): number =>
  point?.dateTime ? Date.parse(point.dateTime) : point?.date ? Date.parse(`${point.date}T00:00:00${IST}`) : Number.NaN;

/** What an event means for bookings (see `GoogleBlockKind`). */
export const kindOf = (event: GoogleEvent): GoogleBlockKind => {
  const mark = event.extendedProperties?.private?.vidhilikhit as OwnMark | undefined;
  if (mark === "session") return "session";
  if (mark === "request") return "request";
  if (mark === "busy") return "own";
  if (AVAILABLE.test(event.summary ?? "")) return "available";
  if (event.transparency === "transparent") return "free";
  if (event.attendees?.some((attendee) => attendee.self && attendee.responseStatus === "declined")) return "free";
  return "busy";
};

/** An event as the Calendar page draws it (null for a cancelled or broken one). */
export const blockOf = (event: GoogleEvent): GoogleBlock | null => {
  const start = instantOf(event.start);
  const end = instantOf(event.end);
  if (event.status === "cancelled" || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return {
    id: event.id,
    title: event.summary?.trim() || null,
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    allDay: Boolean(event.start?.date),
    kind: kindOf(event),
    bookingId: event.extendedProperties?.private?.bookingId ?? null,
    link: event.htmlLink ?? null,
    source: "booking",
  };
};

/** An event's Meet link, wherever Google put it. */
const meetOf = (event: GoogleEvent & { hangoutLink?: string; conferenceData?: { entryPoints?: { entryPointType: string; uri: string }[] } }) =>
  event.hangoutLink ?? event.conferenceData?.entryPoints?.find((point) => point.entryPointType === "video")?.uri ?? null;

/** Google's changes since the last read: the events changed (deleted ones `cancelled`), and where to start next time. */
export type CalendarChanges = { events: GoogleEvent[]; nextSyncToken: string | null };

/** The sync token is too old (Google answered 410): read everything again. */
export class SyncReset extends Error {}

/**
 * The booking Google Calendar: connecting it (OAuth, the refresh token kept
 * encrypted in `google_connection`), its events (busy, "Available", our own),
 * other calendars' busy times, events with Meet links for confirmed bookings
 * (Google emails the invitations), grey events for waiting requests, busy
 * events made in the dashboard, and its changes since the last read.
 */
export const createGoogle = (env: BackendEnv, fetcher: Fetch, db: Db) => {
  const tokenRequest = async (params: Record<string, string>) => {
    const response = await fetcher(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.googleClientId, client_secret: env.googleClientSecret, ...params }),
    });
    const body = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      id_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
    };
    if (!response.ok || !body.access_token) throw new Error(`Google token request failed: ${body.error ?? response.status}`);
    return body;
  };

  const connection = async (): Promise<ConnectionRow | null> =>
    (await db.select<ConnectionRow>("google_connection?select=email,refresh_token,connected_at"))[0] ?? null;

  const accessToken = async (): Promise<string | null> => {
    const row = await connection();
    if (!row) return null;
    if (cachedAccess && cachedAccess.refresh === row.refresh_token && cachedAccess.expires > Date.now() + 60_000) return cachedAccess.token;
    const refreshToken = await decryptText(env.googleTokenKey, row.refresh_token);
    const body = await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
    cachedAccess = { token: body.access_token ?? "", expires: Date.now() + (body.expires_in ?? 3600) * 1000, refresh: row.refresh_token };
    return cachedAccess.token;
  };

  const calendar = async <T>(path: string, init: { method?: string; body?: object } = {}): Promise<{ status: number; body: T }> => {
    const token = await accessToken();
    if (!token) throw new Error("Google Calendar isn't connected");
    const response = await fetcher(`${CALENDAR}${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
  };

  /** An event's Meet link; usually there at once, else looked for again shortly. */
  const meetReady = async (event: GoogleEvent): Promise<string | null> => {
    let meetUrl = meetOf(event);
    for (let attempt = 0; !meetUrl && attempt < 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const again = await calendar<GoogleEvent>(`/calendars/primary/events/${encodeURIComponent(event.id)}`);
      meetUrl = again.status === 200 ? meetOf(again.body) : null;
    }
    return meetUrl;
  };

  return {
    /** Whether the OAuth client and the encryption key are set. */
    configured: Boolean(env.googleClientId && env.googleClientSecret && env.googleTokenKey),

    /** Google's consent page. `prompt=consent` makes Google return a refresh token every time. */
    authUrl: (state: string) =>
      `${AUTH_URL}?${new URLSearchParams({
        client_id: env.googleClientId,
        redirect_uri: googleRedirectUri(env),
        response_type: "code",
        scope: GOOGLE_SCOPES.join(" "),
        access_type: "offline",
        prompt: "consent",
        include_granted_scopes: "false",
        state,
      })}`,

    /** Swaps the code from the callback for the account's email and a refresh token, then saves it (encrypted). */
    connect: async (code: string, userId: string): Promise<{ email: string }> => {
      const body = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: googleRedirectUri(env) });
      const granted = new Set((body.scope ?? "").split(" "));
      if (!GOOGLE_SCOPES.slice(2).every((scope) => granted.has(scope))) throw new Error("missing_scope");
      if (!body.refresh_token) throw new Error("no refresh token");
      // The ID token came straight from Google over TLS, so its claims can be read without checking the signature.
      const claims = JSON.parse(fromBase64Url(body.id_token?.split(".")[1] ?? "")) as { email?: string };
      const email = claims.email ?? "";
      const before = await connection();
      if (before && before.email.toLowerCase() !== email.toLowerCase()) {
        // Another account: start reading its changes afresh, and let the sweep make the waiting requests' grey events there.
        await db.upsert("calendar_settings", { id: true, sync_token: null, synced_at: null, sync_error: null });
        await db.update("bookings?status=eq.awaiting_approval&request_event_id=not.is.null", { request_event_id: null });
      } else {
        // The same account again: an old reading error no longer stands.
        await db.upsert("calendar_settings", { id: true, sync_error: null });
      }
      await db.upsert("google_connection", {
        id: true,
        email,
        refresh_token: await encryptText(env.googleTokenKey, body.refresh_token),
        connected_by: userId,
        connected_at: new Date().toISOString(),
      });
      cachedAccess = null;
      return { email };
    },

    /**
     * Removes the connection (and asks Google to forget the token). The
     * waiting requests' grey events go with the account (the sweep makes them
     * again in the next one), and the next account's changes are read afresh.
     */
    disconnect: async () => {
      const row = await connection();
      if (row) {
        const waiting = await db.select<{ request_event_id: string }>("bookings?select=request_event_id&status=eq.awaiting_approval&request_event_id=not.is.null");
        for (const booking of waiting) {
          await calendar(`/calendars/primary/events/${encodeURIComponent(booking.request_event_id)}?sendUpdates=none`, { method: "DELETE" }).catch(() => undefined);
        }
        await db.update("bookings?status=eq.awaiting_approval&request_event_id=not.is.null", { request_event_id: null });
        await db.upsert("calendar_settings", { id: true, sync_token: null, synced_at: null, sync_error: null });
      }
      await db.remove("google_connection?id=eq.true");
      cachedAccess = null;
      if (row) {
        const token = await decryptText(env.googleTokenKey, row.refresh_token).catch(() => "");
        if (token) await fetcher(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => undefined);
      }
    },

    /** Which account is connected, and since when. */
    status: async () => {
      const row = await connection();
      return { connected: Boolean(row), email: row?.email ?? null, connectedAt: row?.connected_at ?? null };
    },

    /** Whether a calendar is connected (never throws). */
    connected: async () => Boolean(await connection().catch(() => null)),

    /** The booking calendar's events between two instants, as the Calendar page draws them. */
    events: async (from: number, to: number): Promise<GoogleBlock[]> => {
      const blocks: GoogleBlock[] = [];
      let pageToken = "";
      for (let page = 0; page < 8; page += 1) {
        const query = new URLSearchParams({
          singleEvents: "true",
          orderBy: "startTime",
          timeMin: new Date(from).toISOString(),
          timeMax: new Date(to).toISOString(),
          maxResults: "250",
          ...(pageToken ? { pageToken } : {}),
        });
        const { status, body } = await calendar<{ items?: GoogleEvent[]; nextPageToken?: string }>(`/calendars/primary/events?${query}`);
        if (status !== 200) throw new Error(`Google events failed: ${status}`);
        for (const event of body.items ?? []) {
          const block = blockOf(event);
          if (block) blocks.push(block);
        }
        if (!body.nextPageToken) break;
        pageToken = body.nextPageToken;
      }
      return blocks;
    },

    /**
     * Busy stretches in other calendars the booking account can see (free/busy
     * only), by calendar; null for one it can't see.
     */
    freeBusy: async (ids: readonly string[], from: number, to: number): Promise<Map<string, BusyInterval[] | null>> => {
      const result = new Map<string, BusyInterval[] | null>();
      if (ids.length === 0) return result;
      type Calendars = Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }>;
      const { status, body } = await calendar<{ calendars?: Calendars }>("/freeBusy", {
        method: "POST",
        body: { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: ids.map((id) => ({ id })) },
      });
      if (status !== 200) throw new Error(`Google free/busy failed: ${status}`);
      for (const id of ids) {
        const found = body.calendars?.[id];
        result.set(id, !found || (found.errors?.length ?? 0) > 0 ? null : (found.busy ?? []).map((interval) => ({ start: Date.parse(interval.start), end: Date.parse(interval.end) })));
      }
      return result;
    },

    /** Google's changes to the booking calendar since `syncToken` (everything, the first time). */
    changes: async (syncToken: string | null): Promise<CalendarChanges> => {
      const events: GoogleEvent[] = [];
      let pageToken = "";
      for (let page = 0; page < 20; page += 1) {
        const query = new URLSearchParams({
          showDeleted: "true",
          maxResults: "250",
          ...(syncToken ? { syncToken } : {}),
          ...(pageToken ? { pageToken } : {}),
        });
        const { status, body } = await calendar<{ items?: GoogleEvent[]; nextPageToken?: string; nextSyncToken?: string }>(`/calendars/primary/events?${query}`);
        if (status === 410) throw new SyncReset("sync token expired");
        if (status !== 200) throw new Error(`Google changes failed: ${status}`);
        events.push(...(body.items ?? []));
        if (body.nextSyncToken) return { events, nextSyncToken: body.nextSyncToken };
        if (!body.nextPageToken) break;
        pageToken = body.nextPageToken;
      }
      return { events, nextSyncToken: null };
    },

    /** A waiting request as a grey, tentative event that doesn't block the time (no one is invited). */
    createRequestEvent: async (input: { bookingId: string; summary: string; description: string; start: string; end: string }): Promise<string> => {
      const created = await calendar<{ id: string }>("/calendars/primary/events?sendUpdates=none", {
        method: "POST",
        body: {
          summary: input.summary,
          description: input.description,
          start: { dateTime: input.start, timeZone: "Asia/Kolkata" },
          end: { dateTime: input.end, timeZone: "Asia/Kolkata" },
          status: "tentative",
          transparency: "transparent",
          // Banana (yellow), like the dashboard's gold requests.
          colorId: "5",
          reminders: { useDefault: false, overrides: [] },
          extendedProperties: { private: { vidhilikhit: "request" satisfies OwnMark, bookingId: input.bookingId } },
        },
      });
      if (created.status !== 200) throw new Error(`Google request event failed: ${created.status}`);
      return created.body.id;
    },

    /** A busy event made from the dashboard's calendar: it blocks booking times and shows in Google too. */
    createBusyEvent: async (input: { summary: string; start: string; end: string }): Promise<GoogleBlock> => {
      const created = await calendar<GoogleEvent>("/calendars/primary/events?sendUpdates=none", {
        method: "POST",
        body: {
          summary: input.summary,
          start: { dateTime: input.start, timeZone: "Asia/Kolkata" },
          end: { dateTime: input.end, timeZone: "Asia/Kolkata" },
          transparency: "opaque",
          extendedProperties: { private: { vidhilikhit: "busy" satisfies OwnMark } },
        },
      });
      const block = created.status === 200 ? blockOf(created.body) : null;
      if (!block) throw new Error(`Google busy event failed: ${created.status}`);
      return block;
    },

    /** A new title or time for a busy event made from the dashboard. */
    updateBusyEvent: async (eventId: string, input: { summary: string; start: string; end: string }): Promise<GoogleBlock> => {
      const patched = await calendar<GoogleEvent>(`/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=none`, {
        method: "PATCH",
        body: {
          summary: input.summary,
          start: { dateTime: input.start, timeZone: "Asia/Kolkata" },
          end: { dateTime: input.end, timeZone: "Asia/Kolkata" },
        },
      });
      const block = patched.status === 200 ? blockOf(patched.body) : null;
      if (!block) throw new Error(`Google busy event not changed: ${patched.status}`);
      return block;
    },

    /** One event of the booking calendar (null when it's gone). */
    event: async (eventId: string): Promise<GoogleEvent | null> => {
      const { status, body } = await calendar<GoogleEvent>(`/calendars/primary/events/${encodeURIComponent(eventId)}`);
      if (status === 404 || status === 410) return null;
      if (status !== 200) throw new Error(`Google event read failed: ${status}`);
      return body;
    },

    /**
     * Adds the session to the calendar with a Google Meet link and invites the
     * client (Google emails them). `requestId` makes a retry reuse the same Meet.
     */
    createMeetEvent: async (input: {
      requestId: string;
      summary: string;
      description: string;
      start: string;
      end: string;
      /** The client first, then anyone else invited to every session ("Also invite"). */
      attendees: string[];
      bookingId: string;
    }): Promise<MeetEvent> => {
      const created = await calendar<GoogleEvent>("/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all", {
        method: "POST",
        body: {
          summary: input.summary,
          description: input.description,
          start: { dateTime: input.start, timeZone: "Asia/Kolkata" },
          end: { dateTime: input.end, timeZone: "Asia/Kolkata" },
          attendees: input.attendees.map((email) => ({ email })),
          extendedProperties: { private: { vidhilikhit: "session" satisfies OwnMark, bookingId: input.bookingId } },
          conferenceData: { createRequest: { requestId: input.requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } },
          reminders: { useDefault: true },
        },
      });
      if (created.status !== 200) throw new Error(`Google event failed: ${created.status}`);
      return { eventId: created.body.id, meetUrl: await meetReady(created.body) };
    },

    /** A Meet for an event that has none (Google made the event without one); null if Google still gives none. */
    addMeetToEvent: async (eventId: string, requestId: string): Promise<string | null> => {
      const patched = await calendar<GoogleEvent>(`/calendars/primary/events/${encodeURIComponent(eventId)}?conferenceDataVersion=1&sendUpdates=all`, {
        method: "PATCH",
        body: { conferenceData: { createRequest: { requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } } },
      });
      if (patched.status !== 200) throw new Error(`Google Meet not added: ${patched.status}`);
      return meetReady(patched.body);
    },

    /**
     * A session's event with the meeting link Siddhesh changed it to: the
     * link as its place and in its notes, and Google's own Meet taken off
     * (so the invitation never shows the old link); Google tells the client.
     */
    setEventLink: async (eventId: string, url: string, description: string) => {
      const { status } = await calendar(`/calendars/primary/events/${encodeURIComponent(eventId)}?conferenceDataVersion=1&sendUpdates=all`, {
        method: "PATCH",
        body: { location: url, description, conferenceData: null },
      });
      if (status !== 200) throw new Error(`Google event link not changed: ${status}`);
    },

    /** Moves a session's event to a new time; Google tells the client. */
    moveEvent: async (eventId: string, start: string, end: string) => {
      const { status } = await calendar(`/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
        method: "PATCH",
        body: { start: { dateTime: start, timeZone: "Asia/Kolkata" }, end: { dateTime: end, timeZone: "Asia/Kolkata" } },
      });
      if (status !== 200) throw new Error(`Google move failed: ${status}`);
    },

    /** Removes an event; for a session Google tells the client it's cancelled (`notify`). */
    deleteEvent: async (eventId: string, notify = true) => {
      const { status } = await calendar(`/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=${notify ? "all" : "none"}`, { method: "DELETE" });
      if (status !== 204 && status !== 404 && status !== 410) throw new Error(`Google delete failed: ${status}`);
    },
  };
};

export type Google = ReturnType<typeof createGoogle>;
