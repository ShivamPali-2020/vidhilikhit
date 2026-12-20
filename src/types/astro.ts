/**
 * Types for the Vedic astrology engine (`src/lib/astro/`).
 *
 * Self-contained (no `@/` imports) so the backend can import it by relative
 * path later. Longitudes are sidereal (Lahiri) degrees in [0, 360); signs,
 * nakshatras and houses are 0-based indexes unless a name says otherwise.
 */

/** The nine grahas, in the traditional order (Sun … Ketu). */
export type GrahaId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "rahu" | "ketu";

/** The seven grahas with a physical body (no shadow planets), e.g. weekday lords. */
export type VisibleGrahaId = Exclude<GrahaId, "rahu" | "ketu">;

/** How Rahu and Ketu are calculated: the mean node (traditional default) or the true (osculating) node. */
export type NodeType = "mean" | "true";

/** A place on Earth with its IANA time zone (e.g. "Asia/Kolkata"). */
export type GeoPlace = {
  /** Display name, e.g. "Pusad, Maharashtra, India". */
  name: string;
  latitude: number;
  longitude: number;
  timeZone: string;
};

/** Birth details as a visitor types them: local wall-clock date and time at the birth place. */
export type BirthDetails = {
  name: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", 24-hour. */
  time: string;
  place: GeoPlace;
};

/** Where a longitude falls in the nakshatras. */
export type NakshatraPosition = {
  /** 0 = Ashwini … 26 = Revati. */
  index: number;
  /** 1–4. */
  pada: number;
  /** How far through the nakshatra, 0–1. */
  progress: number;
};

/** Strength of a graha from the sign it sits in. */
export type Dignity = "exalted" | "debilitated" | "own" | "none";

/** One graha's place in a birth chart. */
export type PlanetPosition = {
  id: GrahaId;
  longitude: number;
  /** Degrees per day; negative when retrograde. */
  speed: number;
  retrograde: boolean;
  /** Too close to the Sun to be seen (Sun, Rahu and Ketu are never combust). */
  combust: boolean;
  /** 0 = Aries … 11 = Pisces. */
  rashi: number;
  /** Degrees into the sign, 0–30. */
  degree: number;
  nakshatra: NakshatraPosition;
  /** Whole-sign house from the lagna, 1–12. */
  house: number;
  /** Sign in the Navamsa (D9) chart. */
  navamsa: number;
  dignity: Dignity;
};

/** The ascendant (lagna). */
export type LagnaPosition = {
  longitude: number;
  rashi: number;
  degree: number;
  nakshatra: NakshatraPosition;
  navamsa: number;
};

/** A Vimshottari period (mahadasha or antardasha). Dates are ISO instants (UTC). */
export type DashaPeriod = {
  lord: GrahaId;
  start: string;
  end: string;
};

/** A mahadasha with its nine antardashas. */
export type MahaDasha = DashaPeriod & { antardashas: DashaPeriod[] };

/** Why a Manglik placement is softened or cancelled (keys of `ui.json` → `astro.manglikReasons`). */
export type ManglikCancellation = "ownOrExalted" | "houseSign" | "jupiterWithMars" | "jupiterAspect";

/** A point Manglik houses can be counted from. */
export type ManglikPoint = "lagna" | "moon" | "venus";

/** Which Manglik rule a check follows (`astro.config.ts` → `manglik`). */
export type ManglikRule = {
  /** Houses that make Mars Manglik. */
  houses: readonly number[];
  /** Points the houses are counted from. The lagna decides; the Moon or Venus alone make it "mild". */
  from: readonly ManglikPoint[];
};

/** Manglik (Kuja) dosha check. */
export type ManglikResult = {
  /** The rule this check followed. */
  rule: ManglikRule;
  /** House Mars occupies counted from the lagna, the Moon and Venus. */
  houses: Record<ManglikPoint, number>;
  /** Which of the rule's points put Mars in a Manglik house. */
  from: ManglikPoint[];
  cancellations: ManglikCancellation[];
  /** none: no Manglik placement · cancelled: present but cancelled (no dosha) · mild: from the Moon or Venus only · strong: from the lagna. */
  level: "none" | "cancelled" | "mild" | "strong";
};

/** Traditional attributes of a birth star used in matching (avakahada chakra). */
export type BirthStarAttributes = {
  varna: number;
  vashya: number;
  yoni: number;
  gana: number;
  nadi: number;
};

/** The five limbs of the day at a moment (also used for the moment of birth). */
export type PanchangLimbs = {
  /** 0–29: 0–14 Shukla Pratipada … Purnima, 15–29 Krishna Pratipada … Amavasya. */
  tithi: number;
  /** Moon's nakshatra, 0–26. */
  nakshatra: number;
  /** 0–26 (Vishkambha … Vaidhriti). */
  yoga: number;
  /** Index into the karana names, 0–10 (see `karanaName` in the engine). */
  karana: number;
  /** Weekday, 0 = Sunday. */
  vara: number;
};

/** A complete birth chart. */
export type Kundli = {
  birth: BirthDetails;
  /** The birth moment in UTC (ISO). */
  utc: string;
  /** UTC offset at birth, in minutes (from the time zone's history). */
  utcOffsetMinutes: number;
  /** Lahiri ayanamsa used, in degrees. */
  ayanamsa: number;
  nodeType: NodeType;
  lagna: LagnaPosition;
  planets: PlanetPosition[];
  /** Moon within 1° of a nakshatra boundary: a few minutes' error in birth time could change it. */
  moonNearBoundary: boolean;
  dasha: MahaDasha[];
  manglik: ManglikResult;
  attributes: BirthStarAttributes;
  /** Panchang at the moment of birth. */
  limbs: PanchangLimbs;
};

/** One of the eight kootas of Ashtakoota matching. */
export type KootaId = "varna" | "vashya" | "tara" | "yoni" | "maitri" | "gana" | "bhakoot" | "nadi";

/** Score of one koota. */
export type KootaScore = {
  id: KootaId;
  score: number;
  max: number;
};

/** Result of Ashtakoota (guna) matching between two charts. */
export type MilanResult = {
  kootas: KootaScore[];
  total: number;
  /** Always 36. */
  max: number;
  /** Rough reading of the total; the manglik check is reported separately. */
  verdict: "excellent" | "good" | "average" | "low";
  /** Both partners' manglik results balance each other (both or neither). */
  manglikBalanced: boolean;
  /** Same nadi but a traditional exception applies (same rashi with different nakshatras, or vice versa). */
  nadiException: boolean;
  /** Bhakoot dosha present but cancelled by friendly or identical sign lords. */
  bhakootException: boolean;
};

/** A limb of the panchang that may end during the day. */
export type PanchangSpan = {
  index: number;
  /** When it ends (ISO); null if it continues past the next sunrise. */
  end: string | null;
};

/** A stretch of time during the day (ISO instants). */
export type TimeRange = { start: string; end: string };

/** Panchang for one civil day at one place. Times are ISO instants (UTC). */
export type Panchang = {
  /** "YYYY-MM-DD", the local date. */
  date: string;
  place: GeoPlace;
  sunrise: string;
  sunset: string;
  nextSunrise: string;
  moonrise: string | null;
  moonset: string | null;
  /** Weekday at sunrise, 0 = Sunday. */
  vara: number;
  /** Tithis from sunrise to the next sunrise (usually one or two). */
  tithis: PanchangSpan[];
  nakshatras: PanchangSpan[];
  yogas: PanchangSpan[];
  karanas: PanchangSpan[];
  /** Amanta lunar month, 0 = Chaitra … 11 = Phalguna. */
  month: number;
  /** Purnimanta month (North Indian reckoning); differs from `month` in Krishna paksha. */
  purnimantaMonth: number;
  /** Adhika (extra) month: no solar ingress between the two new moons. */
  adhika: boolean;
  shakaYear: number;
  vikramYear: number;
  /** Sidereal sign of the Sun and Moon at sunrise. */
  sunRashi: number;
  moonRashi: number;
  rahuKaal: TimeRange;
  yamaganda: TimeRange;
  gulika: TimeRange;
  abhijit: TimeRange;
};

/** A free tool that makes a PDF (each one's last page asks "Questions?"). */
export type PdfTool = "kundli" | "manglik" | "milan" | "panchang";

/** What a PDF's last page carries: the QR that opens WhatsApp (an image data URL) and the line under it. */
export type PdfAsk = { qr: string; line: string };
