import type { BirthStarAttributes, KootaScore, MilanResult, VisibleGrahaId } from "@/types";
import { astroConfig } from "@/config/astro.config";
import { at } from "@/lib/utils/at";
import { relation, signLord } from "./zodiac";

/**
 * Ashtakoota (guna) matching out of 36, from each partner's Moon sign and
 * nakshatra. Tables follow the common North Indian practice (as published by
 * onlinejyotish.com and most matching software); traditions differ in places,
 * so the result is a starting point for Siddhesh's reading, not a verdict.
 *
 * Index meanings: varna 0 Brahmin · 1 Kshatriya · 2 Vaishya · 3 Shudra;
 * vashya 0 Chatushpada · 1 Manava · 2 Jalachara · 3 Vanachara · 4 Keeta;
 * gana 0 Deva · 1 Manushya · 2 Rakshasa; nadi 0 Adi · 1 Madhya · 2 Antya.
 */

/** Varna of each Moon sign: water signs Brahmin, fire Kshatriya, earth Vaishya, air Shudra. */
const VARNA = [1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0];

/** Yoni animal of each nakshatra (index into YONI_SCORES). */
const YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];

/**
 * Yoni scores. Order: Horse, Elephant, Sheep, Serpent, Dog, Cat, Rat, Cow,
 * Buffalo, Tiger, Deer, Monkey, Mongoose, Lion. Symmetric; sworn enemies score 0.
 */
const YONI_SCORES = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];

/** Gana of each nakshatra. */
const GANA = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];

/** Gana scores, [bride][groom]. */
const GANA_SCORES = [
  [6, 6, 0],
  [5, 6, 0],
  [1, 0, 6],
];

/** Nadi of each nakshatra (Adi, Madhya, Antya repeating in a zigzag). */
const NADI = [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0, 0, 1, 2];

/** Vashya scores, [bride][groom]. */
const VASHYA_SCORES = [
  [2, 1, 1, 0, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0, 0, 1, 2, 0],
  [1, 0, 1, 0, 2],
];

/**
 * Vashya group of a Moon position. Sagittarius is human in its first half and
 * four-footed in its second; Capricorn four-footed then aquatic.
 */
const vashyaOf = (moonLongitude: number): number => {
  const rashi = Math.floor(moonLongitude / 30) % 12;
  const secondHalf = moonLongitude % 30 >= 15;
  switch (rashi) {
    case 0:
    case 1:
      return 0;
    case 2:
    case 5:
    case 6:
    case 10:
      return 1;
    case 3:
    case 11:
      return 2;
    case 4:
      return 3;
    case 7:
      return 4;
    case 8:
      return secondHalf ? 0 : 1;
    default:
      return secondHalf ? 2 : 0; // Capricorn
  }
};

/** Traditional matching attributes of a Moon position (shown in the kundli too). */
export const birthStarAttributes = (moonLongitude: number): BirthStarAttributes => {
  const nakshatra = Math.floor(moonLongitude / (360 / 27)) % 27;
  return {
    varna: at(VARNA, Math.floor(moonLongitude / 30) % 12),
    vashya: vashyaOf(moonLongitude),
    yoni: at(YONI, nakshatra),
    gana: at(GANA, nakshatra),
    nadi: at(NADI, nakshatra),
  };
};

/** The Moon of one partner: sidereal longitude (sign and nakshatra follow from it). */
export type MilanPartner = { moonLongitude: number; manglik: boolean };

/** Tara: count nakshatras from one star to the other; the 3rd, 5th and 7th of each nine are unlucky. */
const taraIsGood = (from: number, to: number): boolean => ![3, 5, 7].includes((((to - from + 27) % 27) % 9) + 1);

/** Graha maitri score from how each Moon-sign lord regards the other. */
const maitriScore = (a: VisibleGrahaId, b: VisibleGrahaId): number => {
  if (a === b) return 5;
  const pair = [relation(a, b), relation(b, a)].sort().join("+");
  const scores: Record<string, number> = {
    "friend+friend": 5,
    "friend+neutral": 4,
    "neutral+neutral": 3,
    "enemy+friend": 1,
    "enemy+neutral": 0.5,
    "enemy+enemy": 0,
  };
  return scores[pair] ?? 0;
};

/**
 * Matches the groom's and bride's Moons. The order matters for Varna, Vashya
 * and Gana, which the tradition scores from each side differently.
 */
export const ashtakoota = (groom: MilanPartner, bride: MilanPartner): MilanResult => {
  const g = birthStarAttributes(groom.moonLongitude);
  const b = birthStarAttributes(bride.moonLongitude);
  const gRashi = Math.floor(groom.moonLongitude / 30) % 12;
  const bRashi = Math.floor(bride.moonLongitude / 30) % 12;
  const gStar = Math.floor(groom.moonLongitude / (360 / 27)) % 27;
  const bStar = Math.floor(bride.moonLongitude / (360 / 27)) % 27;
  const gLord = signLord(gRashi);
  const bLord = signLord(bRashi);

  // Varna: full point when the groom's varna is the same as or higher than the bride's (0 is highest).
  const varna = g.varna <= b.varna ? 1 : 0;
  const tara = (taraIsGood(bStar, gStar) ? 1.5 : 0) + (taraIsGood(gStar, bStar) ? 1.5 : 0);
  const maitri = maitriScore(gLord, bLord);

  // Bhakoot: signs 2/12, 5/9 or 6/8 apart score 0. The dosha is lifted when both signs share a lord or the lords are friends.
  const distance = ((bRashi - gRashi + 12) % 12) + 1;
  const bhakootDosha = [2, 12, 5, 9, 6, 8].includes(distance);
  const bhakootException = bhakootDosha && (gLord === bLord || maitri >= 4);
  const bhakoot = bhakootDosha ? 0 : 7;

  // Nadi: same nadi scores 0; noted as an exception when the rashi or the nakshatra differs while the other is shared.
  const sameNadi = g.nadi === b.nadi;
  const nadi = sameNadi ? 0 : 8;
  const nadiException = sameNadi && ((gRashi === bRashi && gStar !== bStar) || (gStar === bStar && gRashi !== bRashi));

  const kootas: KootaScore[] = [
    { id: "varna", score: varna, max: 1 },
    { id: "vashya", score: at(at(VASHYA_SCORES, b.vashya), g.vashya), max: 2 },
    { id: "tara", score: tara, max: 3 },
    { id: "yoni", score: at(at(YONI_SCORES, g.yoni), b.yoni), max: 4 },
    { id: "maitri", score: maitri, max: 5 },
    { id: "gana", score: at(at(GANA_SCORES, b.gana), g.gana), max: 6 },
    { id: "bhakoot", score: bhakoot, max: 7 },
    { id: "nadi", score: nadi, max: 8 },
  ];
  const total = kootas.reduce((sum, koota) => sum + koota.score, 0);
  const verdicts = astroConfig.milanVerdicts;

  return {
    kootas,
    total,
    max: 36,
    verdict:
      total >= verdicts.excellent ? "excellent" : total >= verdicts.good ? "good" : total >= verdicts.average ? "average" : "low",
    manglikBalanced: groom.manglik === bride.manglik,
    nadiException,
    bhakootException,
  };
};

/** Exposed for tests: the raw tables. */
export const milanTables = { YONI, YONI_SCORES, GANA, NADI } as const;
