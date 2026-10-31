import { at } from "@/lib/utils/at";
import type { GeoPlace } from "@/types";

/**
 * Birth-place search over the bundled GeoNames list (`public/data/places-v1.json`,
 * built by `scripts/build-places.mjs`). The file is fetched the first time a
 * visitor focuses a place field, then searched in memory.
 */

/** URL of the place list; bump the version when the file's format changes. */
export const PLACES_URL = "/data/places-v1.json";

type PlaceRow = [name: string, deva: string, region: number, latitude: number, longitude: number, zone: number];
type PlacesFile = { zones: string[]; regions: string[]; places: PlaceRow[] };

/** A search result: the place plus its region line for display. */
export type PlaceMatch = GeoPlace & { city: string; region: string };

let loading: Promise<PlacesFile> | null = null;

/** Starts (or reuses) the download of the place list. */
export const loadPlaces = (): Promise<PlacesFile> => {
  loading ??= fetch(PLACES_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Place list: HTTP ${response.status}`);
      return response.json() as Promise<PlacesFile>;
    })
    .catch((error: unknown) => {
      loading = null; // allow a retry
      throw error;
    });
  return loading;
};

/** Lower-case, accents removed: "Pūṇe" → "pune". */
const fold = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * Places matching `query`, best first: names that start with the query, then
 * words inside names that do, then names containing it. Indian places come
 * before others with an equal match; within a group the list's population
 * order is kept. Devanagari queries match the Hindi/Marathi names.
 */
export const searchPlaces = (file: PlacesFile, query: string, limit = 8): PlaceMatch[] => {
  const q = fold(query);
  if (q.length < 2) return [];
  const scored: { row: PlaceRow; rank: number; order: number }[] = [];
  file.places.forEach((row, order) => {
    const name = fold(row[0]);
    const deva = row[1];
    let rank = -1;
    if (name.startsWith(q) || (deva && deva.startsWith(query.trim()))) rank = 0;
    else if (name.split(/[\s-]+/).some((word) => word.startsWith(q))) rank = 1;
    else if (name.includes(q) || (deva && deva.includes(query.trim()))) rank = 2;
    if (rank < 0) return;
    const indian = at(file.regions, row[2]).endsWith("India");
    scored.push({ row, rank: rank * 2 + (indian ? 0 : 1), order });
  });
  scored.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return scored.slice(0, limit).map(({ row }) => {
    const region = at(file.regions, row[2]);
    return {
      city: row[0],
      region,
      name: `${row[0]}, ${region}`,
      latitude: row[3],
      longitude: row[4],
      timeZone: at(file.zones, row[5]),
    };
  });
};

/** Every IANA zone in the list, for the manual-entry time-zone picker. */
export const placeTimeZones = (file: PlacesFile): string[] => [...file.zones].sort();
