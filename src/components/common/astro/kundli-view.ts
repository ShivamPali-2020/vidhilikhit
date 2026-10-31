import { formatDegree } from "@/lib/astro/angles";
import { tithiName } from "@/lib/astro/names";
import { grahaOf, nakshatraLord, signLord } from "@/lib/astro/zodiac";
import { fillTemplate, formatClockTime, formatLongDate } from "@/lib/format";
import { at } from "@/lib/utils/at";
import type { AstroNames, BirthDetails, GrahaId, Kundli, Locale, UiDictionary } from "@/types";
import type { ChartProps } from "./charts/chart-types";

/**
 * Turns a calculated Kundli into display text, shared by the on-screen
 * results and the PDF report so both always say the same thing.
 */

export type ToolLabels = UiDictionary["tools"];

/** Which chart to draw: birth chart, Moon chart or Navamsa. */
export type ChartKind = "d1" | "moon" | "d9";

/** `330` → "UTC+05:30". */
export const formatUtcOffset = (minutes: number): string => {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
};

/** `{ d: 19.91, e: 77.58 }` → "19.91° N, 77.58° E". */
export const formatCoordinates = (latitude: number, longitude: number): string =>
  `${Math.abs(latitude).toFixed(2)}° ${latitude >= 0 ? "N" : "S"}, ${Math.abs(longitude).toFixed(2)}° ${longitude >= 0 ? "E" : "W"}`;

/** Birth date, time and place as short strings ("12 May 1990", "2:30 PM", "Pusad, …"), e.g. for PDF chips. */
export const birthSummary = (birth: BirthDetails, labels: ToolLabels, locale: Locale): string[] => [
  formatLongDate(birth.date, locale),
  formatClockTime(birth.time, labels.form.picker),
  birth.place.name,
];

/** Short graha names, keyed by id. */
export const shortNames = (names: AstroNames): Record<GrahaId, string> =>
  Object.fromEntries(Object.entries(names.grahas).map(([id, graha]) => [id, graha.short])) as Record<GrahaId, string>;

/** Everything a chart component needs for one of the three charts. */
export const chartFor = (kundli: Kundli, kind: ChartKind, names: AstroNames, labels: ToolLabels): ChartProps => {
  const moon = grahaOf(kundli.planets, "moon");
  const lagnaRashi = kind === "d9" ? kundli.lagna.navamsa : kind === "moon" ? moon.rashi : kundli.lagna.rashi;
  const placements = kundli.planets.map((planet) => ({
    id: planet.id,
    rashi: kind === "d9" ? planet.navamsa : planet.rashi,
    retrograde: planet.retrograde,
  }));
  const title = { d1: labels.kundli.lagnaChart, moon: labels.kundli.moonChart, d9: labels.kundli.navamsaChart }[kind];
  const description = placements
    .map((placement) => `${names.grahas[placement.id].name} ${at(names.rashis, placement.rashi).name}`)
    .join(", ");
  return {
    lagnaRashi,
    placements,
    short: shortNames(names),
    rashiNames: names.rashis.map((rashi) => rashi.name),
    marks: { lagna: labels.kundli.lagnaMark, retro: labels.kundli.retroMark },
    label: fillTemplate(labels.kundli.chartLabel, {
      chart: title,
      placements: `${labels.kundli.lagna} ${at(names.rashis, lagnaRashi).name}; ${description}`,
    }),
    title,
  };
};

/** The four headline facts: ascendant, Moon sign, birth star, Sun sign. */
export const keyFacts = (kundli: Kundli, names: AstroNames, labels: ToolLabels) => {
  const moon = grahaOf(kundli.planets, "moon");
  const sun = grahaOf(kundli.planets, "sun");
  return [
    {
      label: labels.kundli.lagna,
      value: at(names.rashis, kundli.lagna.rashi).name,
      detail: formatDegree(kundli.lagna.degree),
      rashi: kundli.lagna.rashi,
    },
    {
      label: labels.kundli.rashi,
      value: at(names.rashis, moon.rashi).name,
      detail: formatDegree(moon.degree),
      rashi: moon.rashi,
    },
    {
      label: labels.kundli.nakshatra,
      value: at(names.nakshatras, moon.nakshatra.index),
      detail: fillTemplate(labels.kundli.pada, { pada: moon.nakshatra.pada }),
      rashi: null,
    },
    {
      label: labels.kundli.sunSign,
      value: at(names.rashis, sun.rashi).name,
      detail: formatDegree(sun.degree),
      rashi: sun.rashi,
    },
  ];
};

/** Birth details as label/value pairs. */
export const birthFacts = (kundli: Kundli, names: AstroNames, labels: ToolLabels, locale: Locale) => {
  const { birth, limbs } = kundli;
  return [
    { label: labels.form.date, value: formatLongDate(birth.date, locale) },
    { label: labels.form.time, value: formatClockTime(birth.time, labels.form.picker) },
    { label: labels.form.place, value: birth.place.name },
    { label: labels.kundli.coordinates, value: formatCoordinates(birth.place.latitude, birth.place.longitude) },
    { label: labels.kundli.timeZone, value: `${birth.place.timeZone} (${formatUtcOffset(kundli.utcOffsetMinutes)})` },
    { label: labels.kundli.ayanamsa, value: formatDegree(kundli.ayanamsa) },
    { label: labels.kundli.vara, value: at(names.weekdays, limbs.vara) },
    { label: labels.kundli.tithi, value: tithiName(limbs.tithi, names) },
    { label: labels.kundli.yoga, value: at(names.yogas, limbs.yoga) },
    { label: labels.kundli.karana, value: at(names.karanas, limbs.karana) },
  ];
};

/** Varna, vashya, yoni, gana, nadi and the two lords. */
export const attributeFacts = (kundli: Kundli, names: AstroNames, labels: ToolLabels) => {
  const { attributes } = kundli;
  const moon = grahaOf(kundli.planets, "moon");
  return [
    { label: labels.kundli.rashiLord, value: names.grahas[signLord(moon.rashi)].name },
    { label: labels.kundli.nakshatraLord, value: names.grahas[nakshatraLord(moon.nakshatra.index)].name },
    { label: labels.kundli.varna, value: at(names.varnas, attributes.varna) },
    { label: labels.kundli.vashya, value: at(names.vashyas, attributes.vashya) },
    { label: labels.kundli.yoni, value: at(names.yonis, attributes.yoni) },
    { label: labels.kundli.gana, value: at(names.ganas, attributes.gana) },
    { label: labels.kundli.nadi, value: at(names.nadis, attributes.nadi) },
  ];
};

/** One row of the planet table. */
export type PlanetRow = {
  id: GrahaId | "lagna";
  name: string;
  sign: string;
  degree: string;
  nakshatra: string;
  house: number;
  notes: string[];
};

/** Lagna then the nine grahas, ready for a table. */
export const planetRows = (kundli: Kundli, names: AstroNames, labels: ToolLabels): PlanetRow[] => {
  const { kundli: k } = labels;
  const lagna: PlanetRow = {
    id: "lagna",
    name: k.lagna,
    sign: at(names.rashis, kundli.lagna.rashi).name,
    degree: formatDegree(kundli.lagna.degree),
    nakshatra: `${at(names.nakshatras, kundli.lagna.nakshatra.index)} ${kundli.lagna.nakshatra.pada}`,
    house: 1,
    notes: [],
  };
  return [
    lagna,
    ...kundli.planets.map((planet) => ({
      id: planet.id,
      name: names.grahas[planet.id].name,
      sign: at(names.rashis, planet.rashi).name,
      degree: formatDegree(planet.degree),
      nakshatra: `${at(names.nakshatras, planet.nakshatra.index)} ${planet.nakshatra.pada}`,
      house: planet.house,
      notes: [
        planet.retrograde && planet.id !== "rahu" && planet.id !== "ketu" ? k.retrograde : null,
        planet.combust ? k.combust : null,
        planet.dignity === "none" ? null : k[planet.dignity],
      ].filter((note): note is string => note !== null),
    })),
  ];
};
