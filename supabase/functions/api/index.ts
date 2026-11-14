/**
 * Supabase Edge Function entry - the ONLY Deno-specific file in the backend.
 *
 * All backend code lives in `../_shared/` and uses web-standard APIs, so it also
 * runs in Node.js (the tests prove it) and can move to Node or Next.js later by
 * swapping this file. See docs/backend/SKILL.md.
 */
import { createApp } from "../_shared/app.ts";
import { readEnv } from "../_shared/env.ts";

const app = createApp(readEnv(Deno.env.toObject(), "supabase-edge"));

Deno.serve(app.fetch);
