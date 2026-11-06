import type { BookedOffer, GatewayOfferDetails, Json, OfferAudience, OfferDiscount } from "@/types";

const AUDIENCES: OfferAudience[] = ["all", "new", "loyal", "tag", "chosen"];

type JsonObject = { [key: string]: Json | undefined };

const objectOf = (value: Json | null | undefined): JsonObject | null => (value && typeof value === "object" && !Array.isArray(value) ? value : null);
const textOf = (value: Json | undefined) => (typeof value === "string" && value.trim() ? value.trim() : null);
const paiseOf = (value: Json | undefined) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

const discountOf = (value: Json | undefined): OfferDiscount | null => {
  const discount = objectOf(value);
  if (discount?.type === "flat") return { type: "flat", flatPaise: paiseOf(discount.flatPaise) };
  if (discount?.type === "percent" && typeof discount.percent === "number") {
    return { type: "percent", percent: discount.percent, maxDiscountPaise: typeof discount.maxDiscountPaise === "number" ? discount.maxDiscountPaise : null };
  }
  return null;
};

/** A booking's `offer_details` (Siddhesh's offer as it was when booked), or null when it has none or it can't be read. */
export const bookedOfferFrom = (value: Json | null | undefined): BookedOffer | null => {
  const offer = objectOf(value);
  const name = textOf(offer?.name);
  const discount = discountOf(offer?.discount);
  if (!offer || !name || !discount) return null;
  return {
    name,
    kind: offer.kind === "code" ? "code" : "sale",
    code: textOf(offer.code),
    audience: AUDIENCES.includes(offer.audience as OfferAudience) ? (offer.audience as OfferAudience) : "all",
    discount,
    discountPaise: paiseOf(offer.discountPaise),
  };
};

/** A booking's `gateway_offer_details` (an offer at the payment gateway, as it reported it), or null. */
export const gatewayOfferFrom = (value: Json | null | undefined): GatewayOfferDetails | null => {
  const offer = objectOf(value);
  const provider = textOf(offer?.provider);
  if (!offer || !provider) return null;
  return {
    provider,
    id: textOf(offer.id),
    code: textOf(offer.code),
    title: textOf(offer.title),
    description: textOf(offer.description),
    type: textOf(offer.type),
    discountPaise: paiseOf(offer.discountPaise),
    cashbackPaise: paiseOf(offer.cashbackPaise),
  };
};
