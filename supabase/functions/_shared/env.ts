/**
 * Backend settings.
 *
 * The entry file passes its environment in (`Deno.env.toObject()` on Supabase,
 * `process.env` in Node), so backend code never calls a runtime-specific API.
 * Secrets are set with `supabase secrets set NAME=value` — never committed.
 */
export type BackendEnv = {
  /** Where the code runs, reported by `/health` (e.g. "supabase-edge", "node"). */
  runtime: string;
  /** Browser origins allowed to call the API: the website and local development. */
  allowedOrigins: string[];
  /** The Supabase project's address (`SUPABASE_URL`, set by Supabase itself). */
  supabaseUrl: string;
  /**
   * The project's public key, for calling Supabase with a visitor's own session
   * (row-level security applies). Supabase provides it as `SUPABASE_PUBLISHABLE_KEYS`.
   */
  supabasePublishableKey: string;
  /** Resend API key (secret `RESEND_API_KEY`, sending access only). Empty = emails are off. */
  resendApiKey: string;
  /** Sender of every email (`EMAIL_FROM`), e.g. `Vidhilikhit <no-reply@vidhilikhit.in>`. */
  emailFrom: string;
  /** The website, for links and images in emails (`SITE_URL`), without a trailing slash. */
  siteUrl: string;
};

/** Until a domain is verified in Resend, its test sender (which only reaches the account's own email). */
export const DEFAULT_EMAIL_FROM = "Vidhilikhit <onboarding@resend.dev>";

/** `SUPABASE_PUBLISHABLE_KEYS` is a JSON map of keys by name; the first one is named "default". */
const publishableKey = (source: Record<string, string | undefined>): string => {
  if (source.SUPABASE_PUBLISHABLE_KEY) return source.SUPABASE_PUBLISHABLE_KEY;
  try {
    const keys: unknown = JSON.parse(source.SUPABASE_PUBLISHABLE_KEYS ?? "{}");
    if (keys && typeof keys === "object") {
      const map = keys as Record<string, unknown>;
      const key = map.default ?? Object.values(map)[0];
      if (typeof key === "string") return key;
    }
  } catch {
    // Not JSON: fall through to the legacy key.
  }
  return source.SUPABASE_ANON_KEY ?? "";
};

/** Builds the settings from raw environment variables. */
export const readEnv = (source: Record<string, string | undefined>, runtime: string): BackendEnv => ({
  runtime,
  allowedOrigins: (source.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  supabaseUrl: (source.SUPABASE_URL ?? "").replace(/\/$/, ""),
  supabasePublishableKey: publishableKey(source),
  resendApiKey: source.RESEND_API_KEY ?? "",
  emailFrom: source.EMAIL_FROM || DEFAULT_EMAIL_FROM,
  siteUrl: (source.SITE_URL ?? "").replace(/\/$/, ""),
});
