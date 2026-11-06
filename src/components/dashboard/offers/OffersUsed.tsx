"use client";

import { ArrowUpRight, Copy, CreditCard, Gift, Tag } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { fillTemplate, formatPaise } from "@/lib/format";
import { gatewayName } from "@/lib/payments/names";
import type { BookedOffer, DashboardBooking, GatewayOfferDetails } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { useToast } from "../ui/Toaster";
import { discountText } from "./offer-words";

type Labels = DashboardContent["booking"]["payment"]["used"];

/** One coupon: its icon, name and what it did, then its facts. */
function Coupon({ icon, title, amount, children }: { icon: ReactNode; title: string; amount: string | null; children: ReactNode }) {
  return (
    <li className="rounded-2xl border border-emerald-600/25 bg-emerald-600/[0.06] p-3">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600/15 text-emerald-800 dark:text-emerald-200" aria-hidden>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-semibold text-fg [overflow-wrap:anywhere]">{title}</span>
            {amount ? <span className="shrink-0 font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">{amount}</span> : null}
          </p>
          <div className="mt-1 space-y-0.5 text-xs text-muted">{children}</div>
        </div>
      </div>
    </li>
  );
}

/** A code or an id in the gateway's dashboard, with Copy. */
function Copyable({ label, value, labels }: { label: string; value: string; labels: Labels }) {
  const { content } = useDashboard();
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ text: labels.copied });
    } catch {
      toast({ text: content.booking.errors.generic, tone: "error" });
    }
  };
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span>{label}</span>
      <span className="inline-flex min-w-0 max-w-full items-center gap-0.5">
        <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono font-semibold text-fg [overflow-wrap:anywhere]">{value}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={fillTemplate(labels.copy, { value })}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Copy className="size-3.5" aria-hidden />
        </button>
      </span>
    </p>
  );
}

function OurOffer({ offer, offerId, labels, offerLabels }: { offer: BookedOffer; offerId: string | null; labels: Labels; offerLabels: DashboardContent["offers"] }) {
  return (
    <Coupon icon={<Tag className="size-4" />} title={offer.name} amount={offer.discountPaise > 0 ? fillTemplate(labels.off, { amount: formatPaise(offer.discountPaise, "en") }) : null}>
      <p className="font-medium text-emerald-900 dark:text-emerald-200">{labels.ours}</p>
      {offer.code ? <Copyable label={labels.codeTyped} value={offer.code} labels={labels} /> : <p>{offer.audience === "all" ? labels.sale : labels.personal}</p>}
      <p>
        {discountText(offer.discount, offerLabels)} · {labels.audiences[offer.audience]}
      </p>
      {offerId ? (
        <Link href={`/dashboard/offer/?id=${offerId}`} className="inline-flex items-center gap-0.5 pt-0.5 font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {labels.open}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      ) : null}
    </Coupon>
  );
}

function GatewayOffer({ offer, labels }: { offer: GatewayOfferDetails; labels: Labels }) {
  const gateway = gatewayName(offer.provider);
  const kind = offer.type ? (labels.types[offer.type as keyof Labels["types"]] ?? offer.type) : null;
  const amount =
    offer.discountPaise > 0
      ? fillTemplate(labels.off, { amount: formatPaise(offer.discountPaise, "en") })
      : offer.cashbackPaise > 0
        ? fillTemplate(labels.cashback, { amount: formatPaise(offer.cashbackPaise, "en") })
        : null;
  return (
    <Coupon
      icon={offer.cashbackPaise > 0 && offer.discountPaise === 0 ? <Gift className="size-4" /> : <CreditCard className="size-4" />}
      title={offer.title ?? fillTemplate(labels.unnamed, { gateway })}
      amount={amount}
    >
      <p className="font-medium text-emerald-900 dark:text-emerald-200">
        {fillTemplate(labels.gateway, { gateway })}
        {kind ? ` · ${kind}` : ""}
      </p>
      {offer.description ? <p className="text-fg/80">{offer.description}</p> : null}
      {offer.code ? <Copyable label={labels.code} value={offer.code} labels={labels} /> : null}
      {offer.discountPaise > 0 && offer.cashbackPaise > 0 ? <p>{fillTemplate(labels.cashback, { amount: formatPaise(offer.cashbackPaise, "en") })}</p> : null}
      {offer.cashbackPaise > 0 ? <p>{labels.cashbackNote}</p> : null}
      {offer.id ? <Copyable label={labels.id} value={offer.id} labels={labels} /> : null}
      <p>{fillTemplate(labels.findIt, { gateway })}</p>
    </Coupon>
  );
}

/**
 * Owners: every coupon on a booking, in full. Siddhesh's own offer as it was
 * when booked (the code the client typed, or how it applied by itself, its
 * terms, who it was for, what it took off), and an offer at the payment
 * gateway as the gateway reported it (its name, code, kind, description,
 * what it took off or the cashback, and its id there).
 */
export function OffersUsed({ booking, labels }: { booking: DashboardBooking; labels: Labels }) {
  const { content } = useDashboard();
  const ours = booking.price?.offer ?? null;
  const gateway = booking.price?.gatewayOffer ?? null;
  if (!ours && !gateway) return null;
  return (
    <section className="mt-4" aria-label={labels.title}>
      <h3 className="text-sm font-semibold text-fg">{labels.title}</h3>
      <ul className="mt-2 space-y-2">
        {ours ? <OurOffer offer={ours} offerId={booking.offerId} labels={labels} offerLabels={content.offers} /> : null}
        {gateway ? <GatewayOffer offer={gateway} labels={labels} /> : null}
      </ul>
    </section>
  );
}
