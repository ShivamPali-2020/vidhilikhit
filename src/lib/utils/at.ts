/**
 * `list[index]` for fixed tables indexed by a calculated value (sign,
 * nakshatra…). Throws instead of returning `undefined`, so a bug shows up
 * loudly rather than as a blank on the page.
 */
export const at = <T>(list: readonly T[], index: number): T => {
  const value = list[index];
  if (value === undefined) throw new RangeError(`Index ${index} is outside 0–${list.length - 1}`);
  return value;
};
