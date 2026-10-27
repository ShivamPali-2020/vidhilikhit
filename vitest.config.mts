import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit tests run in Node. That includes the backend (`supabase/functions/_shared`),
 * which proves on every run that it isn't tied to Supabase's Deno runtime.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "supabase/functions/**/*.test.ts", "supabase/tests/**/*.test.ts"],
  },
});
