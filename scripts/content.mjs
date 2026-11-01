#!/usr/bin/env node
/**
 * The website's published content from Supabase, fetched before every build
 * (docs/dashboard/SKILL.md → Publishing). Writes, all git-ignored:
 *   src/generated/published.json  every published document ({ key: changes }), and the
 *                                 approved reviews under `reviews`
 *   src/generated/site.json       just the business details (small; client code imports it)
 *   src/generated/rashifal.json   the Rashifal words' changes by language (client code imports it)
 *   src/generated/pages.json      which pages Siddhesh switched off (`{ hidden: [feature…] }`; client code imports it)
 *   public/build-info.json        when this build ran and the content it holds
 *
 *   node scripts/content.mjs pull     fetch (npm run build and dev run this first)
 *   node scripts/content.mjs ensure   only create empty files where missing (install, tests)
 *
 * On Cloudflare's build (CI) a failed fetch stops the build, so the live site
 * keeps its last good version. Locally it warns and builds from the repo's
 * seed files. Before the content migration exists, it builds from the seed too.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  published: join(root, "src/generated/published.json"),
  site: join(root, "src/generated/site.json"),
  rashifal: join(root, "src/generated/rashifal.json"),
  pages: join(root, "src/generated/pages.json"),
  info: join(root, "public/build-info.json"),
};

const write = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
};

const ensure = () => {
  if (!existsSync(files.published)) write(files.published, {});
  if (!existsSync(files.site)) write(files.site, {});
  if (!existsSync(files.rashifal)) write(files.rashifal, {});
  if (!existsSync(files.pages)) write(files.pages, {});
  if (!existsSync(files.info)) write(files.info, { builtAt: null, contentVersion: null });
};

const fromSeed = (reason) => {
  console.warn(`content: ${reason}; building from the repo's seed content.`);
  write(files.published, {});
  write(files.site, {});
  write(files.rashifal, {});
  write(files.pages, {});
  write(files.info, { builtAt: new Date().toISOString(), contentVersion: null });
};

const pull = async () => {
  for (const file of [".env.local", ".env"]) {
    const path = join(root, file);
    if (existsSync(path)) process.loadEnvFile(path);
  }
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const ci = Boolean(process.env.CI || process.env.WORKERS_CI);
  if (!url || !key) {
    if (ci) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are needed to fetch the published content");
    return fromSeed("Supabase isn't configured");
  }

  let response;
  try {
    response = await fetch(`${url}/rest/v1/rpc/published_content`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    if (ci) throw new Error(`couldn't reach Supabase: ${error}`);
    return fromSeed(`couldn't reach Supabase (${error})`);
  }
  if (response.status === 404) return fromSeed("the content store isn't set up yet (run npx supabase db push)");
  if (!response.ok) {
    const detail = `${response.status} ${await response.text()}`;
    if (ci) throw new Error(`Supabase refused: ${detail}`);
    return fromSeed(`Supabase refused (${detail})`);
  }

  const rows = await response.json();
  const published = Object.fromEntries(rows.map((row) => [row.key, row.content]));

  // Approved reviews, in order (none yet: the site keeps the seed file's).
  const reviews = await fetch(`${url}/rest/v1/rpc/approved_reviews`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => {
    if (ci) throw new Error(`couldn't reach Supabase for reviews: ${error}`);
    return null;
  });
  if (reviews?.ok) published.reviews = await reviews.json();
  else if (reviews && reviews.status !== 404 && ci) throw new Error(`Supabase refused the reviews: ${reviews.status} ${await reviews.text()}`);

  // Siddhesh's own Rashifal from the last 40 days on (older ones can't be shown any more).
  const since = new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10);
  const overrides = await fetch(`${url}/rest/v1/rashifal_overrides?select=period,period_key,rashi,lang,text&period_key=gte.${since.slice(0, 7)}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => {
    if (ci) throw new Error(`couldn't reach Supabase for Rashifal: ${error}`);
    return null;
  });
  if (overrides?.ok) published.rashifal_overrides = await overrides.json();
  else if (overrides && overrides.status !== 404 && ci) throw new Error(`Supabase refused the Rashifal: ${overrides.status} ${await overrides.text()}`);

  const versions = rows.map((row) => row.published_at).filter(Boolean).sort();
  write(files.published, published);
  write(files.site, published.site ?? {});
  write(files.rashifal, Object.fromEntries(["en", "hi", "mr"].flatMap((lang) => (published[`rashifal:${lang}`] ? [[lang, published[`rashifal:${lang}`]]] : []))));
  write(files.pages, published.pages ?? {});
  write(files.info, { builtAt: new Date().toISOString(), contentVersion: versions.at(-1) ?? null });
  const reviewCount = Array.isArray(published.reviews) ? published.reviews.length : 0;
  console.log(`content: ${rows.length} published document${rows.length === 1 ? "" : "s"} (${rows.map((row) => row.key).join(", ") || "none"}), ${reviewCount} approved review${reviewCount === 1 ? "" : "s"}.`);
};

const mode = process.argv[2];
if (mode === "ensure") ensure();
else if (mode === "pull")
  await pull().catch((error) => {
    console.error(`content: ${error.message}`);
    process.exit(1);
  });
else {
  console.error("usage: node scripts/content.mjs pull|ensure");
  process.exit(1);
}
