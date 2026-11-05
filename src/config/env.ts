import { z } from "zod";

/**
 * Public environment settings, validated once.
 *
 * Every value is public (it ships to the browser). Each `process.env.NEXT_PUBLIC_*`
 * is written out in full because Next.js only inlines literal references.
 * Values come from `.env.local` locally and from Cloudflare's build settings in
 * deployment — see `.env.example` and `docs/deployment/SKILL.md`.
 */
const publicEnvSchema = z.object({
  siteUrl: z.url(),
  /** "preview" hides the site from search engines. */
  siteEnv: z.enum(["preview", "production"]),
  supabaseUrl: z.url(),
  supabasePublishableKey: z.string().startsWith("sb_publishable_"),
  apiUrl: z.url(),
  /** Search Console / Bing Webmaster ownership tokens (the `content` of their meta tag); optional. */
  googleSiteVerification: z.string().min(1).optional(),
  bingSiteVerification: z.string().min(1).optional(),
  /** The app's notifications: the public half of the VAPID key pair (`scripts/vapid-keys.mjs`); optional, without it notifications are off. */
  vapidPublicKey: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/).optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

let cached: PublicEnv | undefined;

/** Returns the validated public settings; throws a readable error if any is missing. */
export const getPublicEnv = (): PublicEnv => {
  if (cached) return cached;
  const result = publicEnvSchema.safeParse({
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    siteEnv: process.env.NEXT_PUBLIC_SITE_ENV,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    googleSiteVerification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    bingSiteVerification: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || undefined,
    vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
  });
  if (!result.success) {
    throw new Error(
      `Missing or invalid NEXT_PUBLIC_* settings (see .env.example):\n${z.prettifyError(result.error)}`,
    );
  }
  cached = {
    ...result.data,
    // Stored without a trailing slash so paths can be appended safely.
    siteUrl: result.data.siteUrl.replace(/\/$/, ""),
    apiUrl: result.data.apiUrl.replace(/\/$/, ""),
  };
  return cached;
};
