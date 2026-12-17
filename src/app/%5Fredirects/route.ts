import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildRedirects } from "@/lib/astro/rashifal-years";

export const dynamic = "force-static";

/**
 * `/_redirects` (Cloudflare's redirect file; the folder's `%5F` is an
 * underscore, docs/seo/SKILL.md): the old Wix addresses written by hand in
 * `src/config/redirects.txt`, then the Rashifal years that dropped out.
 */
export function GET() {
  const fixed = readFileSync(join(process.cwd(), "src/config/redirects.txt"), "utf8");
  return new Response(buildRedirects(fixed, Date.now()), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
