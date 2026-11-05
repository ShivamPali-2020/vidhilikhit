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
export const sendEmail = async (env: BackendEnv, fetcher: Fetch, to: string, email: RenderedEmail, key: string, options: SendOptions = {}): Promise<boolean> => {
  const provider = emailProvider(env);
  if (!provider || !to) return false;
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
      console.error(`email ${key} failed (${provider}): ${response.status} ${await response.text()}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`email ${key} failed (${provider})`, error);
    return false;
  }
};
