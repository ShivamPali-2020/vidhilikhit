"use client";

import { Loader2, Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import type { DirectPaymentDetails as Saved } from "@/types";
import { useDashboard } from "./DashboardShell";
import { DirectPaymentFields, type DirectPaymentDraft } from "./DirectPaymentFields";
import { useToast } from "./ui/Toaster";

/**
 * Owners' lines for money paid directly (a booking's or a plan's page): how it
 * came and its reference, for invoices, with **Edit** (or **Add how they
 * paid** when neither was given) opening the same fields as New booking.
 * `onSave` stores the draft (a trimmed reference, "" for none) and throws when
 * it couldn't; `onSaved` reloads the page's data.
 */
export function DirectPaymentDetails({ saved, onSave, onSaved }: { saved: Saved; onSave: (draft: DirectPaymentDraft) => Promise<void>; onSaved: () => void }) {
  const { content } = useDashboard();
  const labels = content.directPayment;
  const toast = useToast();
  const [draft, setDraft] = useState<DirectPaymentDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setFailed(false);
    try {
      await onSave({ method: draft.method, reference: draft.reference.trim() });
      toast({ text: labels.saved });
      setDraft(null);
      onSaved();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (draft) {
    return (
      <div className="mt-4 space-y-4 rounded-2xl border border-border p-4">
        <DirectPaymentFields value={draft} onChange={setDraft} labels={labels} />
        {failed ? (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {labels.error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button size="md" onClick={save} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {labels.save}
          </Button>
          <Button size="md" variant="secondary" onClick={() => setDraft(null)} disabled={busy}>
            {labels.cancel}
          </Button>
        </div>
      </div>
    );
  }

  const empty = !saved.method && !saved.reference;
  return (
    <>
      {empty ? null : (
        <dl className="mt-1.5 space-y-1.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{labels.paidVia}</dt>
            <dd className="text-fg">{saved.method ? labels.methods[saved.method] : labels.none}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{labels.referenceShown}</dt>
            <dd className={saved.reference ? "select-all font-mono text-xs text-fg [overflow-wrap:anywhere]" : "text-muted"}>{saved.reference ?? labels.none}</dd>
          </div>
        </dl>
      )}
      <button
        type="button"
        onClick={() => {
          setFailed(false);
          setDraft({ method: saved.method ?? "upi", reference: saved.reference ?? "" });
        }}
        className="-ml-3 mt-2 inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Pencil className="size-4 shrink-0" aria-hidden />
        {empty ? labels.add : labels.edit}
      </button>
    </>
  );
}
