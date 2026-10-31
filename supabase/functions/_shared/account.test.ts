import { describe, expect, it } from "vitest";
import type { ApiErrorBody, WelcomeResponse } from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { readEnv } from "./env.ts";

const SUPABASE = "https://ref.supabase.co";
const env = readEnv(
  {
    SUPABASE_URL: SUPABASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
    RESEND_API_KEY: "re_test",
    SITE_URL: "https://vidhilikhit.example/",
  },
  "node",
);

type Call = { url: string; init: RequestInit | undefined };

/** Stands in for Supabase Auth, the two database functions, Resend and Brevo. */
const fakeFetch = (options: { user?: boolean; claimed?: object[]; resendOk?: boolean; published?: object[] } = {}) => {
  const calls: Call[] = [];
  const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === `${SUPABASE}/auth/v1/user`) {
      return options.user === false ? new Response("{}", { status: 401 }) : Response.json({ id: "user-1" });
    }
    if (url.endsWith("/rpc/claim_welcome")) return Response.json(options.claimed ?? []);
    if (url.endsWith("/rpc/release_welcome")) return new Response(null, { status: 204 });
    if (url.endsWith("/rpc/published_content")) return Response.json(options.published ?? []);
    if (url === "https://api.resend.com/emails") {
      return options.resendOk === false ? new Response("{}", { status: 403 }) : Response.json({ id: "email-1" });
    }
    if (url === "https://api.brevo.com/v3/smtp/email") return Response.json({ messageId: "<1@smtp-relay.brevo.com>" }, { status: 201 });
    throw new Error(`unexpected fetch ${url}`);
  };
  return { calls, fetcher: fetcher as typeof fetch };
};

const welcome = (fetcher: typeof fetch, token: string | null = "visitor-token") =>
  createApp(env, fetcher).request("/api/account/welcome", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

const asha = { email: "asha@example.com", full_name: "Asha Patil", locale: "mr", gender: "female" };

describe("POST /api/account/welcome", () => {
  it("sends the welcome once, in the person's language, acting with their own session", async () => {
    const { calls, fetcher } = fakeFetch({ claimed: [asha] });
    const response = await welcome(fetcher);
    expect(response.status).toBe(200);
    expect((await response.json()) as WelcomeResponse).toEqual({ ok: true, sent: true });

    const find = (end: string) => calls.find((call) => call.url.endsWith(end));
    const [auth, claim, resend] = [find("/auth/v1/user"), find("/rpc/claim_welcome"), find("/emails")];
    expect(new Headers(auth?.init?.headers).get("Authorization")).toBe("Bearer visitor-token");
    expect(new Headers(claim?.init?.headers).get("apikey")).toBe("sb_publishable_test");
    const headers = new Headers(resend?.init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer re_test");
    expect(headers.get("Idempotency-Key")).toBe("welcome-user-1");
    const body = JSON.parse(String(resend?.init?.body)) as { to: string[]; subject: string; html: string; from: string };
    expect(body.to).toEqual(["asha@example.com"]);
    expect(body.subject).toBe("विधिलिखितमध्ये स्वागत आहे, Asha ✦");
    expect(body.from).toBe("Vidhilikhit <onboarding@resend.dev>");
    expect(body.html).toContain("https://vidhilikhit.example/mr/kundli/");
  });

  it("sends through Brevo, from the vidhilikhit.in sender, once its key is set", async () => {
    const brevoEnv = readEnv(
      {
        SUPABASE_URL: SUPABASE,
        SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
        BREVO_API_KEY: "xkeysib-test",
        RESEND_API_KEY: "re_test",
        EMAIL_FROM: "Vidhilikhit <no-reply@vidhilikhit.in>",
        SITE_URL: "https://vidhilikhit.example",
      },
      "node",
    );
    const { calls, fetcher } = fakeFetch({ claimed: [asha] });
    const response = await createApp(brevoEnv, fetcher).request("/api/account/welcome", { method: "POST", headers: { Authorization: "Bearer visitor-token" } });
    expect((await response.json()) as WelcomeResponse).toEqual({ ok: true, sent: true });
    const sent = calls.find((call) => call.url.includes("brevo"));
    expect(new Headers(sent?.init?.headers).get("api-key")).toBe("xkeysib-test");
    expect(JSON.parse(String(sent?.init?.body))).toMatchObject({
      sender: { name: "Vidhilikhit", email: "no-reply@vidhilikhit.in" },
      to: [{ email: "asha@example.com" }],
      tags: ["welcome"],
    });
    expect(calls.some((call) => call.url.includes("resend"))).toBe(false);
  });

  it("sends nothing when the welcome already went out (or the email isn't proven yet)", async () => {
    const { calls, fetcher } = fakeFetch({ claimed: [] });
    const response = await welcome(fetcher);
    expect((await response.json()) as WelcomeResponse).toEqual({ ok: true, sent: false });
    expect(calls.some((call) => call.url.includes("resend"))).toBe(false);
  });

  it("gives the claim back when Resend refuses, so a later visit retries", async () => {
    const { calls, fetcher } = fakeFetch({ claimed: [asha], resendOk: false });
    const response = await welcome(fetcher);
    expect(response.status).toBe(502);
    expect(((await response.json()) as ApiErrorBody).error.code).toBe("email_failed");
    expect(calls.at(-1)?.url).toBe(`${SUPABASE}/rest/v1/rpc/release_welcome`);
  });

  it("refuses visitors who aren't signed in", async () => {
    expect((await welcome(fakeFetch().fetcher, null)).status).toBe(401);
    expect((await welcome(fakeFetch({ user: false }).fetcher)).status).toBe(401);
  });

  it("says so when emails aren't set up", async () => {
    const bare = createApp(readEnv({}, "node"), fakeFetch().fetcher);
    const response = await bare.request("/api/account/welcome", { method: "POST", headers: { Authorization: "Bearer t" } });
    expect(response.status).toBe(503);
  });

  it("uses the WhatsApp number published from the dashboard", async () => {
    const { calls, fetcher } = fakeFetch({ claimed: [asha], published: [{ key: "site", content: { contact: { whatsapp: "+919800011111" } } }] });
    expect((await welcome(fetcher)).status).toBe(200);
    const body = JSON.parse(String(calls.find((call) => call.url.endsWith("/emails"))?.init?.body)) as { html: string };
    expect(body.html).toContain("https://wa.me/919800011111");
  });
});
