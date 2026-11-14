/**
 * Builds the birth-place lists the free tools search (`src/lib/astro/places.ts`).
 *
 * Source: GeoNames (https://www.geonames.org, CC BY 4.0 - credited in the site footer).
 * 1. Download from https://download.geonames.org/export/dump/:
 *    IN.zip and cities1000.zip (unzip both), admin1CodesASCII.txt,
 *    admin2Codes.txt and countryInfo.txt.
 * 2. Run: node scripts/build-places.mjs <folder with those files>
 *
 * Writes:
 * - `public/data/places-v2.json`, the main list, loaded on first focus:
 *   every Indian town with a known population, every Indian seat (state,
 *   district, taluka towns) and taluka (some towns, like Aundha Nagnath, are
 *   only in GeoNames as their taluka), towns of 15,000+ in neighbouring
 *   countries and cities of 100,000+ everywhere else, sorted by population.
 *   Indian towns of 10,000+ also come under their other English names
 *   ("Chandrapur" for Chanda, "Bombay" for Mumbai), and Indian places carry
 *   their district.
 * - `public/data/places-v2/<letters>.json`: every other Indian village and
 *   locality, split by the first letters of the name (two, or up to four
 *   where fewer would make a big file), fetched only when a search starts
 *   with them.
 *   The main list names the files (`shards`).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: node scripts/build-places.mjs <geonames folder>");
  process.exit(1);
}

const NEIGHBOURS = new Set(["NP", "LK", "BD", "BT", "PK", "MV"]);
const DEVANAGARI = /[ऀ-ॿ]/;
/** Populated places worth offering (not abandoned, historical, destroyed or religious-only sites). */
const LIVED = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5", "PPLC", "PPLF", "PPLL", "PPLR", "PPLS", "PPLX"]);
/** Seats of government: always in the main list. */
const SEATS = new Set(["PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5", "PPLC"]);
/** Indian towns this big also come under their other English names. */
const ALIAS_POPULATION = 10_000;
const MAX_ALIASES = 8;
/** A village file over this many places is split by one more letter. */
const SHARD_LIMIT = 4_000;
const MAX_KEY = 4;

const lines = (file) =>
  readFileSync(join(dir, file), "utf8")
    .split("\n")
    .filter((line) => line && !line.startsWith("#"));

/** Lower-case, accents removed, as the search compares (`fold` in places.ts). */
const fold = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** The letters a village file is chosen by. */
const letters = (text) => fold(text).replace(/[^a-z]/g, "");

const countries = new Map(lines("countryInfo.txt").map((line) => line.split("\t")).map((f) => [f[0], f[4]]));
const admin1 = new Map(lines("admin1CodesASCII.txt").map((line) => line.split("\t")).map((f) => [f[0], f[2]]));
const admin2 = new Map(lines("admin2Codes.txt").map((line) => line.split("\t")).map((f) => [f[0], f[2]]));

/** "District, State, India" (what's known of it). */
const regionOf = (country, a1, a2) =>
  [country === "IN" ? admin2.get(`${country}.${a1}.${a2}`) : null, admin1.get(`${country}.${a1}`), countries.get(country)].filter(Boolean).join(", ");

const read = (file) =>
  lines(file).map((line) => {
    const f = line.split("\t");
    return {
      name: f[2] || f[1],
      alternates: f[3] ? f[3].split(",") : [],
      lat: Number(f[4]),
      lon: Number(f[5]),
      kind: f[6],
      code: f[7],
      country: f[8],
      a1: f[10],
      a2: f[11],
      population: Number(f[14] || 0),
      zone: f[17],
    };
  });

/** Other English names worth searching: Latin letters, capitalised, not a code, not just the name with accents. */
const aliasesOf = (place) => {
  const own = fold(place.name);
  const seen = new Set([own]);
  const found = [];
  for (const alternate of place.alternates) {
    const plain = alternate.normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
    if (!/^[A-Z][A-Za-z .'-]{2,40}$/.test(plain) || /^[A-Z]{2,4}$/.test(plain) || /\b(City of|Lungsod|Dakbayan)\b/.test(plain)) continue;
    const key = fold(plain);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(plain);
    if (found.length === MAX_ALIASES) break;
  }
  return found;
};

const main = [];
const villages = [];

// The world outside India, as before.
for (const place of read("cities1000.txt")) {
  if (place.country === "IN" || !place.zone) continue;
  if (!(NEIGHBOURS.has(place.country) && place.population >= 15_000) && place.population < 100_000) continue;
  main.push({ ...place, region: regionOf(place.country, place.a1, place.a2), deva: "", alias: null });
}

// India, all of it.
const india = read("IN.txt");
const mainKeys = new Set();
const keyOf = (name, region) => `${fold(name)}|${region}`;
for (const place of india) {
  if (place.kind !== "P" || !LIVED.has(place.code)) continue;
  const region = regionOf("IN", place.a1, place.a2);
  const zone = place.zone || "Asia/Kolkata";
  if (place.population > 0 || SEATS.has(place.code)) {
    const deva = place.alternates.find((alt) => DEVANAGARI.test(alt)) ?? "";
    main.push({ ...place, zone, region, deva, alias: null });
    mainKeys.add(keyOf(place.name, region));
    if (place.population >= ALIAS_POPULATION) {
      for (const alias of aliasesOf(place)) main.push({ ...place, zone, region, deva: "", alias, population: place.population - 1 });
    }
  } else {
    villages.push({ name: place.name, region, lat: place.lat, lon: place.lon });
  }
}
// Talukas whose town isn't listed under that name (GeoNames has some towns only as their taluka).
for (const place of india) {
  if (place.code !== "ADM3") continue;
  const region = regionOf("IN", place.a1, place.a2);
  if (mainKeys.has(keyOf(place.name, region))) continue;
  mainKeys.add(keyOf(place.name, region));
  main.push({ ...place, zone: place.zone || "Asia/Kolkata", region, deva: "", alias: null, population: Math.min(place.population, 5_000) });
}

// Villages: one per name in a district (GeoNames repeats some), none already in the main list.
const villageKeys = new Set();
const kept = villages.filter((place) => {
  const key = keyOf(place.name, place.region);
  if (mainKeys.has(key) || villageKeys.has(key) || !letters(place.name)) return false;
  villageKeys.add(key);
  return true;
});

main.sort((a, b) => b.population - a.population);
const zones = [...new Set(main.map((row) => row.zone))];
const regions = [...new Set(main.map((row) => row.region))];
const round = (value) => Math.round(value * 100) / 100;

/** Village files: by two letters, then one more letter (up to four) wherever a file would be too big. */
const shards = new Map();
const split = (places, length) => {
  const groups = new Map();
  for (const place of places) {
    const key = letters(place.name).slice(0, length);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(place);
  }
  for (const [key, group] of groups) {
    if (group.length > SHARD_LIMIT && key.length === length && length < MAX_KEY) split(group, length + 1);
    else shards.set(key, group);
  }
};
split(kept, 2);

const out = "public/data";
rmSync(join(out, "places-v2"), { recursive: true, force: true });
mkdirSync(join(out, "places-v2"), { recursive: true });
for (const [key, places] of shards) {
  places.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
  const shardRegions = [...new Set(places.map((place) => place.region))];
  writeFileSync(
    join(out, "places-v2", `${key}.json`),
    // [name, region index, latitude, longitude]; all in India (Asia/Kolkata).
    JSON.stringify({ regions: shardRegions, places: places.map((place) => [place.name, shardRegions.indexOf(place.region), round(place.lat), round(place.lon)]) }),
  );
}

writeFileSync(
  join(out, "places-v2.json"),
  JSON.stringify({
    version: 2,
    source: "GeoNames (geonames.org), CC BY 4.0",
    zones,
    regions,
    // [name, Devanagari name or "", region index, latitude, longitude, time-zone index, the place's own name when `name` is another name for it]
    places: main.map((row) => {
      const base = [row.alias ?? row.name, row.deva, regions.indexOf(row.region), round(row.lat), round(row.lon), zones.indexOf(row.zone)];
      return row.alias ? [...base, row.name] : base;
    }),
    // The village files (`places-v2/<key>.json`), by the first letters of their names.
    shards: [...shards.keys()].sort(),
  }),
);
const sizes = [...shards.values()].map((places) => places.length);
console.log(`${main.length} main places (${main.filter((row) => row.alias).length} other names), ${zones.length} time zones, ${regions.length} regions`);
console.log(`${kept.length} villages in ${shards.size} files (largest ${Math.max(...sizes)})`);
