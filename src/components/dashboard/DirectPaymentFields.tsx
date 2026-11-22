"use client";

import { useId } from "react";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { DIRECT_PAYMENT_METHODS, REFERENCE_MAX } from "@/lib/payments/direct";
import { cn } from "@/lib/utils/cn";
import type { DirectPaymentMethod } from "@/types";
import type { DashboardContent } from "./dashboard.schema";
import { ChoiceChips } from "./ui/controls";

export type DirectPaymentDraft = { method: DirectPaymentMethod; reference: string };

/**
 * How money paid to Siddhesh directly came (UPI, bank transfer, cash, card,
 * other) and its reference ID, for invoices: New booking's "Already paid",
 * Give a plan's "Paid directly", and the editor on a booking's or a plan's
 * page. The hint under the reference says what to copy for the chosen method.
 */
export function DirectPaymentFields({
  value,
  onChange,
  labels,
}: {
  value: DirectPaymentDraft;
  onChange: (next: DirectPaymentDraft) => void;
  labels: DashboardContent["directPayment"];
}) {
  const ids = { reference: useId(), hint: useId() };
  return (
    <div className="space-y-4">
      <div>
        <p className={labelClass}>{labels.method}</p>
        <ChoiceChips
          className="mt-1.5"
          label={labels.method}
          value={value.method}
          choices={DIRECT_PAYMENT_METHODS.map((method) => ({ value: method, label: labels.methods[method] }))}
          onChange={(method) => onChange({ ...value, method })}
        />
      </div>
      <div>
        <label htmlFor={ids.reference} className={labelClass}>
          {labels.reference}
        </label>
        <input
          id={ids.reference}
          value={value.reference}
          onChange={(event) => onChange({ ...value, reference: event.target.value })}
          maxLength={REFERENCE_MAX}
          autoComplete="off"
          spellCheck={false}
          placeholder={value.method === "upi" ? labels.referencePlaceholder : undefined}
          aria-describedby={ids.hint}
          className={cn(fieldClass, "font-mono text-sm")}
        />
        <p id={ids.hint} className={hintClass}>
          {labels.referenceHints[value.method]}
        </p>
      </div>
    </div>
  );
}
