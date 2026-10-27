import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/config/env";
import type { Database } from "@/types";

/** The site's Supabase client, typed with the database schema. */
export type Supabase = SupabaseClient<Database>;

let client: Promise<Supabase> | undefined;

/**
 * The browser's Supabase client, created on first use. supabase-js is loaded
 * only then, so pages that never sign in don't download it.
 *
 * - Only the **publishable** key is used; row-level security decides what each
 *   person can read or change.
 * - The session lives in this browser's storage and refreshes itself.
 * - Google sign-in uses the PKCE flow: on the way back, the `?code=` in the
 *   address is exchanged for a session automatically.
 */
export const getSupabase = (): Promise<Supabase> => {
  client ??= import("@supabase/supabase-js").then(({ createClient }) => {
    const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
    return createClient<Database>(supabaseUrl, supabasePublishableKey, {
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  });
  return client;
};
