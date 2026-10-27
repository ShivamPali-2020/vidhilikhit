import { Hono } from "hono";
import type { ApiErrorBody, WelcomeResponse } from "../../../src/types/api.ts";
import { welcomeEmail, type EmailLocale } from "./emails/welcome-email.ts";
import type { BackendEnv } from "./env.ts";

/** `fetch`, passed in so tests can stand in for Supabase and Resend. */
export type Fetch = typeof fetch;

type ClaimedProfile = { email: string; full_name: string; locale: string; gender: string | null };

const LOCALES: readonly EmailLocale[] = ["en", "hi", "mr"];

const failure = (code: string, message: string): ApiErrorBody => ({ ok: false, error: { code, message } });

/**
 * Routes for signed-in visitors. Each one acts with the visitor's own session
 * (their access token, checked by Supabase Auth), so row-level security still
 * applies; the backend never uses the secret key here.
 *
 * `POST /account/welcome` sends the welcome email once per account:
 * 1. Supabase Auth confirms the token belongs to a real, signed-in account.
 * 2. `claim_welcome()` marks the profile, returning it only the first time and
 *    only once the email is proven.
 * 3. Resend sends the email (an idempotency key stops doubles). If that
 *    fails, `release_welcome()` lets the next visit try again.
 */
export const accountRoutes = (env: BackendEnv, fetcher: Fetch) => {
  const app = new Hono();

  app.post("/welcome", async (c) => {
    const token = c.req.header("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    if (!env.supabaseUrl || !env.supabasePublishableKey || !env.resendApiKey || !env.siteUrl) {
      return c.json(failure("not_configured", "Emails are not set up yet."), 503);
    }

    const asVisitor = { apikey: env.supabasePublishableKey, Authorization: `Bearer ${token}` };
    const user = await fetcher(`${env.supabaseUrl}/auth/v1/user`, { headers: asVisitor });
    if (!user.ok) return c.json(failure("unauthorized", "Sign in again."), 401);
    const { id } = (await user.json()) as { id: string };

    const rpc = (name: string) =>
      fetcher(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { ...asVisitor, "Content-Type": "application/json" },
        body: "{}",
      });

    const claimed = await rpc("claim_welcome");
    if (!claimed.ok) throw new Error(`claim_welcome failed: ${claimed.status} ${await claimed.text()}`);
    const [profile] = (await claimed.json()) as ClaimedProfile[];
    if (!profile) return c.json({ ok: true, sent: false } satisfies WelcomeResponse);

    const locale = LOCALES.find((code) => code === profile.locale) ?? "en";
    const email = welcomeEmail({
      firstName: profile.full_name.trim().split(/\s+/)[0] ?? "",
      email: profile.email,
      locale,
      siteUrl: env.siteUrl,
    });
    const sent = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `welcome-${id}`,
      },
      body: JSON.stringify({ from: env.emailFrom, to: [profile.email], subject: email.subject, html: email.html, text: email.text }),
    });
    if (!sent.ok) {
      // Logged for the function logs; the claim goes back so the next visit retries.
      console.error(`welcome email failed: ${sent.status} ${await sent.text()}`);
      await rpc("release_welcome");
      return c.json(failure("email_failed", "The welcome email couldn't be sent."), 502);
    }
    return c.json({ ok: true, sent: true } satisfies WelcomeResponse);
  });

  return app;
};
