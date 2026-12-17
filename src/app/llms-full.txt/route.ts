import { buildLlmsTxt } from "@/lib/seo/llms";

export const dynamic = "force-static";

/** `/llms-full.txt`: `/llms.txt` with every consultation, question and policy in full (docs/seo/SKILL.md → AI search). */
export async function GET() {
  return new Response(await buildLlmsTxt(true), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
