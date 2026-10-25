/**
 * Builds `public/data/places-v1.json`, the birth-place list the free tools search.
 *
 * Source: GeoNames (https://www.geonames.org, CC BY 4.0 — credited in the site footer).
 * 1. Download from https://download.geonames.org/export/dump/:
 *    cities1000.zip (unzip it), admin1CodesASCII.txt and countryInfo.txt.
 * 2. Run: node scripts/build-places.mjs <folder with those files>
 *
 * Kept: every Indian place with 1,000+ people, towns of 15,000+ in neighbouring
 * countries, and cities of 100,000+ everywhere else. Sorted by population, so
 * the search can stop at the first good matches.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: node scripts/build-places.mjs <geonames folder>");
  process.exit(1);
}

const NEIGHBOURS = new Set(["NP", "LK", "BD", "BT", "PK", "MV"]);
const DEVANAGARI = /[\u0900-\u097F]/;

const lines = (file) =>
  readFileSync(join(dir, file), "utf8")
    .split("\n")
    .filter((line) => line && !line.startsWith("#"));

const countries = new Map(
  lines("countryInfo.txt")
    .map((line) => line.split("\t"))
    .map((f) => [f[0], f[4]]),
);
const admin1 = new Map(
  lines("admin1CodesASCII.txt")
    .map((line) => line.split("\t"))
    .map((f) => [f[0], f[2]]),
);

const rows = [];
for (const line of lines("cities1000.txt")) {
  const f = line.split("\t");
  const [name, ascii, alternates, lat, lon, country, admin, population, zone] = [
    f[1],
    f[2],
    f[3],
    f[4],
    f[5],
    f[8],
    f[10],
    Number(f[14] || 0),
    f[17],
  ];
  const keep = country === "IN" || (NEIGHBOURS.has(country) && population >= 15000) || population >= 100000;
  if (!keep || !zone) continue;
  const region = [admin1.get(`${country}.${admin}`), countries.get(country)].filter(Boolean).join(", ");
  const deva = country === "IN" ? (alternates.split(",").find((alt) => DEVANAGARI.test(alt)) ?? "") : "";
  rows.push({ name: ascii || name, deva, region, lat: Number(lat), lon: Number(lon), zone, population });
}
rows.sort((a, b) => b.population - a.population);

const zones = [...new Set(rows.map((row) => row.zone))];
const regions = [...new Set(rows.map((row) => row.region))];
const data = {
  version: 1,
  source: "GeoNames (geonames.org), CC BY 4.0",
  zones,
  regions,
  // [name, Devanagari name or "", region index, latitude, longitude, time-zone index]
  places: rows.map((row) => [
    row.name,
    row.deva,
    regions.indexOf(row.region),
    Math.round(row.lat * 100) / 100,
    Math.round(row.lon * 100) / 100,
    zones.indexOf(row.zone),
  ]),
};

mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/places-v1.json", JSON.stringify(data));
console.log(`${rows.length} places, ${zones.length} time zones, ${regions.length} regions`);
