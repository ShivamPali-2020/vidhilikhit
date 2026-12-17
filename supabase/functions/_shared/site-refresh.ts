import { seoConfig } from "../../../src/config/seo.config.ts";
import { dailyRebuildDue, freshUrls, istDay, sitemapUrls } from "../../../src/lib/seo/fresh-pages.ts";
import type { BackendEnv } from "./env.ts";
import type { Fetch } from "./http.ts";
import type { createDb } from "./supabase.ts";

type Db = ReturnType<typeof createDb>;

/** Heartbeats (`job_heartbeats.name`): the last daily rebuild started, and the last build IndexNow was told about. */
export const DAILY_REBUILD_HEARTBEAT = "daily-rebuild";
export const INDEXNOW_HEARTBEAT = "indexnow";

type BuildInfo = { builtAt?: string | null; siteEnv?: string | null };

/**
 * Keeping search engines' copy of the daily pages fresh (docs/seo/SKILL.md →
 * Fresh every day). The sweep calls `runDue()` every 5 minutes:
 * - **daily rebuild**: from 00:05 India time, once a day, it POSTs Cloudflare's
 *   deploy hook (`DEPLOY_HOOK_URL`, the one Publish uses), so the pre-rendered
 *   pages carry the new day's readings; a refused hook is tried again next sweep;
 * - **IndexNow**: when the live site's `build-info.json` shows a production
 *   build newer than the last one pinged, it sends that day's fresh URLs (from
 *   the site's own sitemap) to IndexNow, once per build. Preview sites are
 *   never pinged.
 * Never throws: the sweep must go on.
 */
export const createSiteRefresh = (env: BackendEnv, fetcher: Fetch, db: Db, now: () => number) => {
  const lastRun = async (name: string): Promise<string | null> => {
    const rows = await db.select<{ ran_at: string }>(`job_heartbeats?select=ran_at&name=eq.${name}`);
    return rows[0]?.ran_at ?? null;
  };
  const mark = (name: string, at: string) => db.upsert("job_heartbeats", { name, ran_at: at });

  const rebuild = async (): Promise<boolean> => {
    if (!env.deployHookUrl) return false;
    try {
      if (!dailyRebuildDue(now(), await lastRun(DAILY_REBUILD_HEARTBEAT))) return false;
      const response = await fetcher(env.deployHookUrl, { method: "POST" });
      if (!response.ok) {
        console.error(`daily rebuild: deploy hook refused: ${response.status}`);
        return false;
      }
      await mark(DAILY_REBUILD_HEARTBEAT, new Date(now()).toISOString());
      return true;
    } catch (error) {
      console.error("daily rebuild not started", error);
      return false;
    }
  };

  const pingIndexNow = async (): Promise<number> => {
    if (!env.siteUrl) return 0;
    try {
      const info = await fetcher(`${env.siteUrl}/build-info.json`, { headers: { "Cache-Control": "no-cache" } });
      if (!info.ok) return 0;
      const { builtAt, siteEnv } = (await info.json()) as BuildInfo;
      if (siteEnv !== "production" || !builtAt || Number.isNaN(Date.parse(builtAt))) return 0;
      const last = await lastRun(INDEXNOW_HEARTBEAT);
      if (last && Date.parse(last) >= Date.parse(builtAt)) return 0;

      const sitemap = await fetcher(`${env.siteUrl}/sitemap.xml`);
      if (!sitemap.ok) return 0;
      const urls = freshUrls(sitemapUrls(await sitemap.text()), istDay(Date.parse(builtAt)));
      if (urls.length > 0) {
        const { host } = new URL(env.siteUrl);
        const response = await fetcher(seoConfig.indexNowEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({ host, key: seoConfig.indexNowKey, keyLocation: `${env.siteUrl}/${seoConfig.indexNowKey}.txt`, urlList: urls }),
        });
        if (!response.ok) {
          console.error(`IndexNow refused: ${response.status}`);
          return 0;
        }
      }
      await mark(INDEXNOW_HEARTBEAT, builtAt);
      return urls.length;
    } catch (error) {
      console.error("IndexNow not pinged", error);
      return 0;
    }
  };

  /** One sweep's turn: whether the daily rebuild started, and how many URLs IndexNow was given. */
  const runDue = async (): Promise<{ rebuilt: boolean; indexNow: number }> => ({ rebuilt: await rebuild(), indexNow: await pingIndexNow() });

  return { runDue };
};
