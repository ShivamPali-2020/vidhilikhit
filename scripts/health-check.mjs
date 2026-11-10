#!/usr/bin/env node
/**
 * The production pipeline's health check after a release (.github/workflows/production.yml).
 *
 *   API_URL      https://<prod ref>.supabase.co/functions/v1/api   its /health must answer ok
 *   PROJECT_REF  the production Supabase ref                        the site must be built against it
 *   SITE_URL     https://vidhilikhit.in (empty: site not checked)   waits for this commit's build, then the pages
 *   COMMIT       the released commit
 *
 * The site is built by Cloudflare (Workers Builds, branch `live`), so this waits
 * for `build-info.json` to name the commit, up to 20 minutes.
 */
const { API_URL = "", PROJECT_REF = "", SITE_URL = "", COMMIT = "" } = process.env;
const site = SITE_URL.replace(/\/$/, "");
const problems = [];

const get = async (url) => {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { redirect: "follow", headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(20_000) });
      return { status: response.status, text: await response.text() };
    } catch (error) {
      if (attempt === 3) return { status: 0, text: String(error) };
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  }
};

const health = await get(`${API_URL}/health`);
if (health.status === 200 && JSON.parse(health.text).ok === true) console.log(`✓ api ${API_URL}/health`);
else problems.push(`api /health answered ${health.status}: ${health.text.slice(0, 200)}`);

if (!site) {
  console.log("::warning::PROD_SITE_URL isn't set, so the website wasn't checked.");
} else {
  const deadline = Date.now() + 20 * 60_000;
  let info = null;
  while (Date.now() < deadline) {
    const response = await get(`${site}/build-info.json?t=${Date.now()}`);
    info = response.status === 200 ? JSON.parse(response.text) : null;
    if (info?.commit === COMMIT) break;
    console.log(`waiting for Cloudflare's build of ${COMMIT.slice(0, 7)} (live: ${info?.commit?.slice(0, 7) ?? "unknown"})…`);
    await new Promise((resolve) => setTimeout(resolve, 20_000));
  }
  if (info?.commit !== COMMIT) {
    problems.push(`the website didn't go live with ${COMMIT.slice(0, 7)} within 20 minutes: see Cloudflare → Workers & Pages → vidhilikhit-prod → Deployments`);
  } else {
    console.log(`✓ ${site} is built from ${COMMIT.slice(0, 7)} (${info.builtAt})`);
    if (info.siteEnv !== "production") problems.push(`the site was built with NEXT_PUBLIC_SITE_ENV=${info.siteEnv}, not production`);
    if (info.supabase !== `${PROJECT_REF}.supabase.co`) problems.push(`the site talks to ${info.supabase}, not the production Supabase project`);
    const pages = [
      ["/en/", "<html"],
      ["/hi/", "<html"],
      ["/mr/", "<html"],
      ["/en/services/", "<html"],
      ["/robots.txt", "Sitemap:"],
      ["/sitemap.xml", "<urlset"],
    ];
    for (const [path, expect] of pages) {
      const response = await get(`${site}${path}`);
      if (response.status === 200 && response.text.includes(expect)) console.log(`✓ ${path}`);
      else problems.push(`${path} answered ${response.status}${response.status === 200 ? ` without "${expect}"` : ""}`);
    }
  }
}

for (const problem of problems) console.log(`::error::${problem}`);
if (problems.length) process.exit(1);
console.log("Production is healthy.");
