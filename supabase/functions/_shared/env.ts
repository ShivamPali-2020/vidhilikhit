/**
 * Backend settings.
 *
 * The entry file passes its environment in (`Deno.env.toObject()` on Supabase,
 * `process.env` in Node), so backend code never calls a runtime-specific API.
 * Secrets are set with `supabase secrets set NAME=value` - never committed.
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
  /** Brevo API key (secret `BREVO_API_KEY`). When set, emails go through Brevo instead of Resend. */
  brevoApiKey: string;
  /** Resend API key (secret `RESEND_API_KEY`, sending access only). With neither key, emails are off. */
  resendApiKey: string;
  /** Sender of every email (`EMAIL_FROM`), e.g. `Vidhilikhit <no-reply@vidhilikhit.in>`; with Brevo it must be a sender verified there. */
  emailFrom: string;
  /**
   * Sender of marketing emails (`MARKETING_FROM`, optional; default `EMAIL_FROM`), e.g.
   * `Siddhesh · Vidhilikhit <no-reply@vidhilikhit.in>`, so clients tell them apart from booking emails.
   */
  marketingFrom: string;
  /**
   * Marketing emails sent per day at most (`MARKETING_DAILY_LIMIT`, default 200), so Brevo's
   * free 300 a day always leaves room for booking emails; bigger lists carry on the next day.
   */
  marketingDailyLimit: number;
  /** The website, for links and images in emails (`SITE_URL`), without a trailing slash. */
  siteUrl: string;
  /**
   * The project's secret key, for the backend's own writes (bookings,
   * payments), which bypass row-level security. Supabase provides it as
   * `SUPABASE_SECRET_KEYS`; it never leaves the backend.
   */
  supabaseSecretKey: string;
  /** The payment gateway new orders use (`PAYMENT_PROVIDER`: `cashfree`, the default, `razorpay` or `phonepe`; see `payments/index.ts`). */
  paymentProvider: string;
  /** Razorpay API keys (`RAZORPAY_KEY_ID` is public; `RAZORPAY_KEY_SECRET` is not). Test keys until launch. */
  razorpayKeyId: string;
  razorpayKeySecret: string;
  /** Checks that webhook calls really come from Razorpay (`RAZORPAY_WEBHOOK_SECRET`). */
  razorpayWebhookSecret: string;
  /**
   * Cashfree's keys (`CASHFREE_CLIENT_ID`, the App ID; `CASHFREE_CLIENT_SECRET`,
   * which also signs its webhooks) and which of its environments they're for
   * (`CASHFREE_ENV`: `sandbox` for test keys, the default, or `production`).
   */
  cashfreeClientId: string;
  cashfreeClientSecret: string;
  cashfreeEnv: "sandbox" | "production";
  /**
   * PhonePe's keys (`PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`,
   * `PHONEPE_CLIENT_VERSION`, from its Business dashboard → Developer
   * Settings), which of its environments they're for (`PHONEPE_ENV`:
   * `sandbox` for test keys, the default, or `production`), and the user name
   * and password set for its webhook there (`PHONEPE_WEBHOOK_USERNAME`,
   * `PHONEPE_WEBHOOK_PASSWORD`), which prove a webhook call is PhonePe's.
   */
  phonepeClientId: string;
  phonepeClientSecret: string;
  phonepeClientVersion: string;
  phonepeEnv: "sandbox" | "production";
  phonepeWebhookUsername: string;
  phonepeWebhookPassword: string;
  /** The Google OAuth client for the calendar (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). */
  googleClientId: string;
  googleClientSecret: string;
  /** Encrypts the saved Google connection and signs the connect step (`GOOGLE_TOKEN_KEY`, 32 random bytes, base64). */
  googleTokenKey: string;
  /** Scheduled jobs prove themselves with it (`CRON_SECRET`; the same value is in the database vault). */
  cronSecret: string;
  /**
   * The app's notifications (`push/push.ts`): the site's VAPID key pair
   * (`VAPID_PUBLIC_KEY`, also the website's `NEXT_PUBLIC_VAPID_PUBLIC_KEY`;
   * `VAPID_PRIVATE_KEY`, secret), made by `scripts/vapid-keys.mjs`. Without
   * them no notification is sent.
   */
  vapidPublicKey: string;
  vapidPrivateKey: string;
  /**
   * Cloudflare's deploy hook for the website (`DEPLOY_HOOK_URL`, Workers &
   * Pages → vidhilikhit → Settings → Builds → Deploy Hooks): publishing in the
   * dashboard POSTs to it to rebuild the site. Anyone with it can start builds.
   */
  deployHookUrl: string;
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

/** `SUPABASE_SECRET_KEYS` is a JSON map like the publishable one; older projects have `SUPABASE_SERVICE_ROLE_KEY`. */
const secretKey = (source: Record<string, string | undefined>): string => {
  if (source.SUPABASE_SECRET_KEY) return source.SUPABASE_SECRET_KEY;
  try {
    const keys: unknown = JSON.parse(source.SUPABASE_SECRET_KEYS ?? "{}");
    if (keys && typeof keys === "object") {
      const map = keys as Record<string, unknown>;
      const key = map.default ?? Object.values(map)[0];
      if (typeof key === "string") return key;
    }
  } catch {
    // Not JSON: fall through to the legacy key.
  }
  return source.SUPABASE_SERVICE_ROLE_KEY ?? "";
};

/** A whole number from 0 to 10,000 (0 stops marketing emails); 200 when unset or not a number. */
const dailyLimit = (value: string | undefined): number => {
  const count = Number(value);
  return value?.trim() && Number.isInteger(count) && count >= 0 ? Math.min(count, 10_000) : 200;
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
  brevoApiKey: source.BREVO_API_KEY ?? "",
  resendApiKey: source.RESEND_API_KEY ?? "",
  emailFrom: source.EMAIL_FROM || DEFAULT_EMAIL_FROM,
  marketingFrom: source.MARKETING_FROM || source.EMAIL_FROM || DEFAULT_EMAIL_FROM,
  marketingDailyLimit: dailyLimit(source.MARKETING_DAILY_LIMIT),
  siteUrl: (source.SITE_URL ?? "").replace(/\/$/, ""),
  supabaseSecretKey: secretKey(source),
  paymentProvider: (source.PAYMENT_PROVIDER ?? "").trim().toLowerCase() || "cashfree",
  razorpayKeyId: source.RAZORPAY_KEY_ID ?? "",
  razorpayKeySecret: source.RAZORPAY_KEY_SECRET ?? "",
  razorpayWebhookSecret: source.RAZORPAY_WEBHOOK_SECRET ?? "",
  cashfreeClientId: (source.CASHFREE_CLIENT_ID ?? "").trim(),
  cashfreeClientSecret: (source.CASHFREE_CLIENT_SECRET ?? "").trim(),
  cashfreeEnv: (source.CASHFREE_ENV ?? "").trim().toLowerCase() === "production" ? "production" : "sandbox",
  phonepeClientId: (source.PHONEPE_CLIENT_ID ?? "").trim(),
  phonepeClientSecret: (source.PHONEPE_CLIENT_SECRET ?? "").trim(),
  phonepeClientVersion: (source.PHONEPE_CLIENT_VERSION ?? "").trim() || "1",
  phonepeEnv: (source.PHONEPE_ENV ?? "").trim().toLowerCase() === "production" ? "production" : "sandbox",
  phonepeWebhookUsername: (source.PHONEPE_WEBHOOK_USERNAME ?? "").trim(),
  phonepeWebhookPassword: source.PHONEPE_WEBHOOK_PASSWORD ?? "",
  googleClientId: source.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: source.GOOGLE_CLIENT_SECRET ?? "",
  googleTokenKey: source.GOOGLE_TOKEN_KEY ?? "",
  cronSecret: source.CRON_SECRET ?? "",
  vapidPublicKey: (source.VAPID_PUBLIC_KEY ?? "").trim(),
  vapidPrivateKey: (source.VAPID_PRIVATE_KEY ?? "").trim(),
  deployHookUrl: source.DEPLOY_HOOK_URL ?? "",
});
