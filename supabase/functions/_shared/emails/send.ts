import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import type { RenderedEmail } from "./welcome-email.ts";

/**
 * Which service sends the backend's emails: Brevo when `BREVO_API_KEY` is set
 * (it can send from vidhilikhit.in, verified with records Wix DNS accepts),
 * otherwise Resend (`RESEND_API_KEY`; its test sender only reaches the
 * account's own address), or none.
 */
export const emailProvider = (env: BackendEnv): "brevo" | "resend" | null =>
  env.brevoApiKey ? "brevo" : env.resendApiKey ? "resend" : null;

/** `Vidhilikhit <no-reply@vidhilikhit.in>` → `{ name, email }` (a bare address works too). */
export const parseSender = (from: string): { name?: string; email: string } => {
  const match = from.match(/^\s*(.*?)\s*<([^<>\s]+)>\s*$/);
  return match ? { ...(match[1] ? { name: match[1] } : {}), email: match[2] ?? "" } : { email: from.trim() };
};

/** A file attached to an email: its name and its bytes as base64. */
export type EmailAttachment = { name: string; content: string };

/**
 * What an email may add: its own sender and headers such as
 * `List-Unsubscribe` (marketing), and files (session notes).
 */
export type SendOptions = { from?: string; headers?: Record<string, string>; attachments?: EmailAttachment[] };

/** Bytes as base64, in pieces (one call per megabyte would overflow the stack). */
export const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
};

/**
 * Sends one email and says whether the service took it. It never throws: a
 * failed email mustn't undo a booking. `key` names the email (`received-<id>`):
 * Resend uses it to drop a repeat; Brevo has no such switch, so callers send
 * each email once (the booking moves and the welcome claim make sure of it),
 * and its first word becomes a tag to find emails in Brevo's logs.
 */
export const sendEmail = async (env: BackendEnv, fetcher: Fetch, to: string, email: RenderedEmail, key: string, options: SendOptions = {}): Promise<boolean> =>
  (await sendEmailWithReason(env, fetcher, to, email, key, options)).ok;

/** What the email service said when it refused an email, short enough to show an owner. */
const reasonFrom = (status: number, text: string): string => {
  try {
    const body = JSON.parse(text) as { message?: string; error?: string; code?: string };
    const said = body.message ?? body.error ?? body.code;
    if (said) return `${said} (${status})`.slice(0, 300);
  } catch {
    // Not JSON: the text itself.
  }
  return `${text.trim() || "No answer"} (${status})`.slice(0, 300);
};

/**
 * `sendEmail`, saying why when it didn't go: no email service set up, or the
 * service's own words (Brevo: an unverified sender, a bad key…). Shown to
 * owners for a campaign's test email, so a problem can be fixed.
 */
export const sendEmailWithReason = async (
  env: BackendEnv,
  fetcher: Fetch,
  to: string,
  email: RenderedEmail,
  key: string,
  options: SendOptions = {},
): Promise<{ ok: true } | { ok: false; reason: string }> => {
  const provider = emailProvider(env);
  if (!provider) return { ok: false, reason: "No email service is set up (BREVO_API_KEY or RESEND_API_KEY)." };
  if (!to) return { ok: false, reason: "No email address to send to." };
  try {
    const response =
      provider === "brevo"
        ? await fetcher("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: { "api-key": env.brevoApiKey, "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              sender: parseSender(options.from ?? env.emailFrom),
              to: [{ email: to }],
              subject: email.subject,
              htmlContent: email.html,
              textContent: email.text,
              tags: [key.split("-")[0] ?? "email"],
              ...(options.headers ? { headers: options.headers } : {}),
              ...(options.attachments?.length ? { attachment: options.attachments.map(({ name, content }) => ({ name, content })) } : {}),
            }),
          })
        : await fetcher("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
            body: JSON.stringify({
              from: options.from ?? env.emailFrom,
              to: [to],
              subject: email.subject,
              html: email.html,
              text: email.text,
              ...(options.headers ? { headers: options.headers } : {}),
              ...(options.attachments?.length ? { attachments: options.attachments.map(({ name, content }) => ({ filename: name, content })) } : {}),
            }),
          });
    if (!response.ok) {
      const text = await response.text();
      console.error(`email ${key} failed (${provider}): ${response.status} ${text}`);
      return { ok: false, reason: `${provider === "brevo" ? "Brevo" : "Resend"}: ${reasonFrom(response.status, text)}` };
    }
    return { ok: true };
  } catch (error) {
    console.error(`email ${key} failed (${provider})`, error);
    return { ok: false, reason: `The email service couldn't be reached${error instanceof Error ? `: ${error.message}` : ""}`.slice(0, 300) };
  }
};
