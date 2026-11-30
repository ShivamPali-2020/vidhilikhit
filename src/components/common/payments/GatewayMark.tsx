import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { PaymentProviderId } from "@/types";

/**
 * A payment gateway's mark (their own symbol, from Simple Icons, CC0, drawn
 * from the gateways' press kits) on a small white tile, so its brand colour
 * reads in both themes. Cashfree has no published symbol: a shield stands in,
 * beside its name. Decorative: the gateway's name is always written next to it.
 */
const MARKS: Partial<Record<PaymentProviderId, { path: string; className: string }>> = {
  phonepe: {
    className: "fill-brand-phonepe",
    path: "M10.206 9.941h2.949v4.692c-.402.201-.938.268-1.34.268-1.072 0-1.609-.536-1.609-1.743V9.941zm13.47 4.816c-1.523 6.449-7.985 10.442-14.433 8.919C2.794 22.154-1.199 15.691.324 9.243 1.847 2.794 8.309-1.199 14.757.324c6.449 1.523 10.442 7.985 8.919 14.433zm-6.231-5.888a.887.887 0 0 0-.871-.871h-1.609l-3.686-4.222c-.335-.402-.871-.536-1.407-.402l-1.274.401c-.201.067-.268.335-.134.469l4.021 3.82H6.386c-.201 0-.335.134-.335.335v.67c0 .469.402.871.871.871h.938v3.217c0 2.413 1.273 3.82 3.418 3.82.67 0 1.206-.067 1.877-.335v2.145c0 .603.469 1.072 1.072 1.072h.938a.432.432 0 0 0 .402-.402V9.874h1.542c.201 0 .335-.134.335-.335v-.67z",
  },
  razorpay: {
    className: "fill-brand-razorpay",
    path: "M22.436 0l-11.91 7.773-1.174 4.276 6.625-4.297L11.65 24h4.391l6.395-24zM14.26 10.098L3.389 17.166 1.564 24h9.008l3.688-13.902Z",
  },
};

export function GatewayMark({ id, className }: { id: PaymentProviderId; className?: string }) {
  const mark = MARKS[id];
  return (
    <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-white ring-1 ring-border", className)} aria-hidden>
      {mark ? (
        <svg viewBox="0 0 24 24" className={cn("size-3.5", mark.className)} focusable="false">
          <path d={mark.path} />
        </svg>
      ) : (
        <ShieldCheck className="size-3.5 text-accent-ink" />
      )}
    </span>
  );
}
