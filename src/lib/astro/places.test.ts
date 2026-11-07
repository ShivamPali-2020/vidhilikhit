import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mergeMatches, searchPlaces, searchVillageFile, villageFileFor } from "./places";

// The real lists, as the site serves them.
const main = JSON.parse(readFileSync("public/data/places-v2.json", "utf8")) as Parameters<typeof searchPlaces>[0];
const villagesFor = (query: string) => {
  const key = villageFileFor(main.shards, query);
  return key ? searchVillageFile(JSON.parse(readFileSync(`public/data/places-v2/${key}.json`, "utf8")) as Parameters<typeof searchVillageFile>[0], query) : [];
};
const search = (query: string) => mergeMatches(searchPlaces(main, query), villagesFor(query));

describe("birth places", () => {
  it("finds renamed towns by their names today, with the district left out when it's the town's", () => {
    const [chandrapur] = search("Chandrapur");
    expect(chandrapur).toMatchObject({ city: "Chandrapur", also: "Chanda", region: "Maharashtra, India", timeZone: "Asia/Kolkata" });
    expect(chandrapur?.latitude).toBeCloseTo(19.95, 1);
    expect(search("Bombay")[0]).toMatchObject({ city: "Bombay", also: "Mumbai" });
    expect(search("Sambhajinagar")[0]).toMatchObject({ also: "Aurangabad" });
  });

  it("finds towns GeoNames has only as their taluka, and villages by their first letters", () => {
    expect(search("Aundha").map((match) => match.name)).toEqual(expect.arrayContaining(["Aundha Nagnath, Hingoli, Maharashtra, India", "Aundha Buzurg, Buldhana, Maharashtra, India"]));
    expect(search("Pusad")[0]?.name).toBe("Pusad, Yavatmal, Maharashtra, India");
  });

  it("searches villages only from three letters, in the longest file that fits", () => {
    expect(villageFileFor(main.shards, "Au")).toBeNull();
    expect(villageFileFor(["au", "aun", "aund"], "Aundha")).toBe("aund");
    expect(villageFileFor(["au", "aun"], "Āur")).toBe("au");
    expect(villageFileFor(["au"], "पुणे")).toBeNull();
  });

  it("keeps the world's cities and Devanagari names", () => {
    expect(search("London")[0]).toMatchObject({ city: "London", timeZone: "Europe/London" });
    expect(search("पुणे")[0]?.city).toBe("Pune");
  });
});
