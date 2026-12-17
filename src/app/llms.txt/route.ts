import { buildLlmsTxt } from "@/lib/seo/llms";

export const dynamic = "force-static";

/** `/llms.txt`: the site in plain text for AI assistants (docs/seo/SKILL.md → AI search). */
export async function GET() {
  return new Response(await buildLlmsTxt(false), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
