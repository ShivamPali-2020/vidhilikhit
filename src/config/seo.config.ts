/**
 * Search-engine settings that aren't words (docs/seo/SKILL.md). Shared with
 * the backend, so it imports nothing.
 */
export const seoConfig = {
  /**
   * IndexNow (Bing, Yandex, Seznam…; ChatGPT search reads Bing's index): the
   * site's key. Public by design: `public/<key>.txt` holds it, which proves
   * the site is ours. To change it, rename that file and change it here.
   */
  indexNowKey: "201db37615d7cc5dde0b16aac07db985",
  /** Where IndexNow pings go (it shares them with every engine that takes part). */
  indexNowEndpoint: "https://api.indexnow.org/indexnow",
  /**
   * AI assistants' and AI search's crawlers, named in `robots.txt` as allowed
   * (everything is allowed anyway; naming them makes it plain). Cloudflare's
   * own AI-crawler block must stay off (docs/seo/SKILL.md → AI search).
   */
  aiCrawlers: [
    "OAI-SearchBot",
    "ChatGPT-User",
    "GPTBot",
    "PerplexityBot",
    "Perplexity-User",
    "Claude-SearchBot",
    "Claude-User",
    "ClaudeBot",
    "Google-Extended",
    "Applebot-Extended",
    "Bingbot",
  ],
} as const;
