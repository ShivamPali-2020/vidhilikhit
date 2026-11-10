#!/usr/bin/env node
/**
 * The production pipeline's migration check (.github/workflows/production.yml).
 * Reads `supabase migration list --output-format json` saved in a file:
 *
 *   node scripts/migration-status.mjs migrations.json             every migration applied, none unknown
 *   node scripts/migration-status.mjs migrations.json --preview   lists what a release will apply
 *                                                                 (warning on lines that drop, delete or rename)
 *
 * Either way it fails when the database has a migration this branch doesn't
 * (production got ahead of master: merge master first).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [file, mode] = process.argv.slice(2);
const preview = mode === "--preview";
const { migrations } = JSON.parse(readFileSync(file, "utf8"));
if (!Array.isArray(migrations) || migrations.length === 0) throw new Error("Couldn't read the migration list.");

for (const row of migrations) console.log(`${row.local || "-"}  ${row.remote || "(not applied)"}`);
const pending = migrations.filter((row) => row.local && !row.remote).map((row) => row.local);
const unknown = migrations.filter((row) => row.remote && !row.local).map((row) => row.remote);

if (unknown.length) console.log(`::error::The production database has migrations this branch does not: ${unknown.join(", ")}. Merge master first.`);

if (preview) {
  const folder = "supabase/migrations";
  const files = readdirSync(folder);
  console.log(pending.length ? `\nThis release applies ${pending.length} migration${pending.length === 1 ? "" : "s"}:` : "\nThis release applies no migrations.");
  for (const version of pending) {
    const name = files.find((entry) => entry.startsWith(`${version}_`)) ?? version;
    console.log(`  ${name}`);
    if (!name.endsWith(".sql")) continue;
    const risky = readFileSync(join(folder, name), "utf8")
      .split("\n")
      .map((line, index) => ({ line: line.trim(), number: index + 1 }))
      .filter(({ line }) => !line.startsWith("--") && /\b(drop|truncate|delete\s+from|rename)\b/i.test(line));
    for (const { line, number } of risky) console.log(`::warning file=${folder}/${name},line=${number}::Drops, deletes or renames: ${line.slice(0, 120)}`);
  }
} else if (pending.length) {
  console.log(`::error::Not applied to production: ${pending.join(", ")}.`);
}

if (unknown.length || (!preview && pending.length)) process.exit(1);
