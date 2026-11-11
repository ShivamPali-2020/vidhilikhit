/**
 * A price as a ladder (docs/offers/SKILL.md → Price ladder): what the parts
 * are worth (a combo's or a plan's Worth), its own price, an offer on top,
 * and what the client pays. The card shows the top line crossed out, the
 * final price and the whole saving; "How you save" and the pay step show
 * every step. Pure and self-contained, so cards, the pay step and the
 * dashboard's previews agree.
 */

/** One step down from the top price: the combo's or plan's own saving, or an offer. */
export type LadderStep = { kind: "bundle" | "offer"; label: string | null; offPaise: number };

/** Every figure of a price, in paise. */
export type PriceLadder = {
  /** The price crossed out on the card: the Worth when it's above the price, else the price while an offer takes some off; null when nothing is saved. */
  topPaise: number | null;
  /** Worth (only when it's above the price). */
  worthPaise: number | null;
  /** The consultation's or plan's own price. */
  pricePaise: number;
  /** What the client pays. */
  payPaise: number;
  /** The steps from the top price down to what they pay, in order (empty when nothing is saved). */
  steps: LadderStep[];
  /** Everything saved from the top price, and as a whole percent of it (rounded down, so never claims more). */
  savePaise: number;
  savePercent: number;
};

/**
 * The ladder for a price. `worthPaise` is a combo's or plan's Worth (counted
 * only above the price); `offer` what an offer takes off the price (a sale
 * or code, already worked out by `discountFor`), never more than the price.
 */
export const priceLadder = (input: {
  pricePaise: number;
  worthPaise?: number | null;
  offer?: { label: string | null; offPaise: number } | null;
}): PriceLadder => {
  const pricePaise = Math.max(0, Math.round(input.pricePaise));
  const worthPaise = input.worthPaise && input.worthPaise > pricePaise ? Math.round(input.worthPaise) : null;
  const offPaise = Math.min(pricePaise, Math.max(0, Math.round(input.offer?.offPaise ?? 0)));
  const steps: LadderStep[] = [];
  if (worthPaise !== null) steps.push({ kind: "bundle", label: null, offPaise: worthPaise - pricePaise });
  if (offPaise > 0) steps.push({ kind: "offer", label: input.offer?.label ?? null, offPaise });
  const payPaise = pricePaise - offPaise;
  const topPaise = steps.length > 0 ? (worthPaise ?? pricePaise) : null;
  const savePaise = topPaise === null ? 0 : topPaise - payPaise;
  return {
    topPaise,
    worthPaise,
    pricePaise,
    payPaise,
    steps,
    savePaise,
    savePercent: topPaise ? Math.floor((savePaise / topPaise) * 100) : 0,
  };
};
