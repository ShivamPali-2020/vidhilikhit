import { at } from "@/lib/utils/at";
import type { GeoPlace } from "@/types";

/**
 * Birth-place search over the bundled GeoNames lists, built by
 * `scripts/build-places.mjs`:
 * - the main list (`public/data/places-v2.json`): every Indian town and
 *   taluka, towns in neighbouring countries and the world's cities, Indian
 *   towns also under their other English names ("Chandrapur" for Chanda).
 *   Fetched the first time a visitor focuses a place field, then searched in
 *   memory;
 * - India's villages and localities (`public/data/places-v2/<letters>.json`),
 *   one small file per first letters of the name, fetched once a search has
 *   three letters.
 */

/** URL of the main list; bump the version when the files' format changes. */
export const PLACES_URL = "/data/places-v2.json";
const VILLAGES_URL = "/data/places-v2";

type PlaceRow = [name: string, deva: string, region: number, latitude: number, longitude: number, zone: number, own?: string];
type PlacesFile = { zones: string[]; regions: string[]; places: PlaceRow[]; shards: string[] };
type VillageRow = [name: string, region: number, latitude: number, longitude: number];
type VillageFile = { regions: string[]; places: VillageRow[] };

/** A search result: the place plus its lines for display. */
export type PlaceMatch = GeoPlace & {
  city: string;
  region: string;
  /** The place's own name when it was found by another ("Chanda" for Chandrapur). */
  also?: string;
};

let loading: Promise<PlacesFile> | null = null;
const villageFiles = new Map<string, Promise<VillageFile>>();

const fetchJson = <T>(url: string): Promise<T> =>
  fetch(url).then((response) => {
    if (!response.ok) throw new Error(`Place list: HTTP ${response.status}`);
    return response.json() as Promise<T>;
  });

/** Starts (or reuses) the download of the main list. */
export const loadPlaces = (): Promise<PlacesFile> => {
  loading ??= fetchJson<PlacesFile>(PLACES_URL).catch((error: unknown) => {
    loading = null; // allow a retry
    throw error;
  });
  return loading;
};

/** Lower-case, accents removed: "Pūṇe" → "pune". */
const fold = (text: string): string => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** The village file a search is in: the longest file name its first letters start with (null: under three letters, or none). */
export const villageFileFor = (shards: readonly string[], query: string): string | null => {
  const letters = fold(query).replace(/[^a-z]/g, "");
  if (letters.length < 3) return null;
  let best: string | null = null;
  for (const key of shards) if (letters.startsWith(key) && key.length > (best?.length ?? 0)) best = key;
  return best;
};

/** "Chandrapur, Maharashtra, India" rather than "Chandrapur, Chandrapur, …": the district goes when it's the town's name. */
const regionFor = (city: string, region: string) => {
  const [first, ...rest] = region.split(", ");
  return rest.length >= 2 && first && fold(first).replace(/ district$/, "") === fold(city) ? rest.join(", ") : region;
};

const matchOf = (city: string, fullRegion: string, latitude: number, longitude: number, timeZone: string, also?: string): PlaceMatch => {
  const region = regionFor(city, fullRegion);
  return { city, region, name: `${city}, ${region}`, latitude, longitude, timeZone, ...(also ? { also } : {}) };
};

/** How well a name fits: 0 starts with the query, 1 a word in it does, 2 contains it, -1 not at all. */
const rankOf = (name: string, q: string): number => {
  const folded = fold(name);
  if (folded.startsWith(q)) return 0;
  if (folded.split(/[\s-]+/).some((word) => word.startsWith(q))) return 1;
  return folded.includes(q) ? 2 : -1;
};

/**
 * Places in the main list matching `query`, best first: names that start
 * with the query, then words inside names that do, then names containing
 * it. Indian places come before others with an equal match; within a group
 * the list's population order is kept. Devanagari queries match the
 * Hindi/Marathi names. `rank` says how each matched (for merging villages in).
 */
export const searchPlaces = (file: PlacesFile, query: string, limit = 8): (PlaceMatch & { rank: number })[] => {
  const q = fold(query);
  if (q.length < 2) return [];
  const scored: { row: PlaceRow; rank: number; order: number }[] = [];
  file.places.forEach((row, order) => {
    const deva = row[1];
    let rank = rankOf(row[0], q);
    if (deva && deva.startsWith(query.trim())) rank = 0;
    else if (rank < 0 && deva && deva.includes(query.trim())) rank = 2;
    if (rank < 0) return;
    const indian = at(file.regions, row[2]).endsWith("India");
    scored.push({ row, rank: rank * 2 + (indian ? 0 : 1), order });
  });
  scored.sort((a, b) => a.rank - b.rank || a.order - b.order);
  const seen = new Set<string>();
  const found: (PlaceMatch & { rank: number })[] = [];
  for (const { row, rank } of scored) {
    // A place found by its own name and another shows once.
    const key = `${row[6] ?? row[0]}|${row[3]},${row[4]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ ...matchOf(row[0], at(file.regions, row[2]), row[3], row[4], at(file.zones, row[5]), row[6]), rank: Math.floor(rank / 2) });
    if (found.length === limit) break;
  }
  return found;
};

/** Starts (or reuses) the download of one village file. */
const loadVillages = (key: string): Promise<VillageFile> => {
  let file = villageFiles.get(key);
  if (!file) {
    file = fetchJson<VillageFile>(`${VILLAGES_URL}/${key}.json`).catch((error: unknown) => {
      villageFiles.delete(key); // allow a retry
      throw error;
    });
    villageFiles.set(key, file);
  }
  return file;
};

/** Villages whose names start with the query (the shortest names first: the closest matches). */
export const searchVillageFile = (file: VillageFile, query: string, limit = 8): PlaceMatch[] => {
  const q = fold(query);
  const found: PlaceMatch[] = [];
  for (const row of file.places) {
    if (rankOf(row[0], q) !== 0) continue;
    found.push(matchOf(row[0], at(file.regions, row[1]), row[2], row[3], "Asia/Kolkata"));
    if (found.length === limit) break;
  }
  return found;
};

/** Indian villages for a search of three letters or more (an empty list when there's no file for it). */
export const searchVillages = async (file: PlacesFile, query: string, limit = 8): Promise<PlaceMatch[]> => {
  const key = villageFileFor(file.shards, query);
  return key ? searchVillageFile(await loadVillages(key), query, limit) : [];
};

/**
 * One list from both: towns that start with the query (or have a word that
 * does), then villages that start with it, then towns that only contain
 * it; each place once.
 */
export const mergeMatches = (towns: readonly (PlaceMatch & { rank: number })[], villages: readonly PlaceMatch[], limit = 8): PlaceMatch[] => {
  const seen = new Set<string>();
  const list: PlaceMatch[] = [];
  for (const match of [...towns.filter((town) => town.rank < 2), ...villages, ...towns.filter((town) => town.rank >= 2)]) {
    if (seen.has(match.name)) continue;
    seen.add(match.name);
    const place: PlaceMatch & { rank?: number } = { ...match };
    delete place.rank;
    list.push(place);
    if (list.length === limit) break;
  }
  return list;
};

/** Every IANA zone in the list, for the manual-entry time-zone picker. */
export const placeTimeZones = (file: PlacesFile): string[] => [...file.zones].sort();
