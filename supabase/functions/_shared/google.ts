import type { BusyInterval } from "../../../src/lib/booking-rules/slots.ts";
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

/**
 * The owner's Google Calendar: connecting it (OAuth, the refresh token kept
 * encrypted in `google_connection`), its busy times, and events with Meet
 * links for confirmed bookings (Google emails the client the invitation).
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

    /** Removes the connection (and asks Google to forget the token). */
    disconnect: async () => {
      const row = await connection();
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

    /** Busy times in the main calendar between two instants (none when not connected). */
    busy: async (from: number, to: number): Promise<BusyInterval[]> => {
      if (!(await connection())) return [];
      const { status, body } = await calendar<{ calendars?: { primary?: { busy?: { start: string; end: string }[] } } }>("/freeBusy", {
        method: "POST",
        body: { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id: "primary" }] },
      });
      if (status !== 200) throw new Error(`Google free/busy failed: ${status}`);
      return (body.calendars?.primary?.busy ?? []).map((interval) => ({ start: Date.parse(interval.start), end: Date.parse(interval.end) }));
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
      attendee: string;
    }): Promise<MeetEvent> => {
      type Event = { id: string; hangoutLink?: string; conferenceData?: { entryPoints?: { entryPointType: string; uri: string }[] } };
      const meetOf = (event: Event) =>
        event.hangoutLink ?? event.conferenceData?.entryPoints?.find((point) => point.entryPointType === "video")?.uri ?? null;
      const created = await calendar<Event>("/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all", {
        method: "POST",
        body: {
          summary: input.summary,
          description: input.description,
          start: { dateTime: input.start, timeZone: "Asia/Kolkata" },
          end: { dateTime: input.end, timeZone: "Asia/Kolkata" },
          attendees: [{ email: input.attendee }],
          conferenceData: { createRequest: { requestId: input.requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } },
          reminders: { useDefault: true },
        },
      });
      if (created.status !== 200) throw new Error(`Google event failed: ${created.status}`);
      let meetUrl = meetOf(created.body);
      // Meet links are usually ready at once; if not, look again shortly.
      for (let attempt = 0; !meetUrl && attempt < 2; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const again = await calendar<Event>(`/calendars/primary/events/${encodeURIComponent(created.body.id)}`);
        meetUrl = again.status === 200 ? meetOf(again.body) : null;
      }
      return { eventId: created.body.id, meetUrl };
    },

    /** Moves a session's event to a new time; Google tells the client. */
    moveEvent: async (eventId: string, start: string, end: string) => {
      const { status } = await calendar(`/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
        method: "PATCH",
        body: { start: { dateTime: start, timeZone: "Asia/Kolkata" }, end: { dateTime: end, timeZone: "Asia/Kolkata" } },
      });
      if (status !== 200) throw new Error(`Google move failed: ${status}`);
    },

    /** Removes a session's event; Google tells the client it's cancelled. */
    deleteEvent: async (eventId: string) => {
      const { status } = await calendar(`/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: "DELETE" });
      if (status !== 204 && status !== 404 && status !== 410) throw new Error(`Google delete failed: ${status}`);
    },
  };
};

export type Google = ReturnType<typeof createGoogle>;
