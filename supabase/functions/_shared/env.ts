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
};

/** Builds the settings from raw environment variables. */
export const readEnv = (source: Record<string, string | undefined>, runtime: string): BackendEnv => ({
  runtime,
  allowedOrigins: (source.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
});
