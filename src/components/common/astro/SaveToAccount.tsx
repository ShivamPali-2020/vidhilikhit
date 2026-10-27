"use client";

import { BookmarkCheck, BookmarkPlus, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveKundli } from "@/lib/account/account-data";
import { localizedHref } from "@/lib/i18n/paths";
import { getSupabase } from "@/lib/supabase/client";
import type { BirthDetails, Locale, UiDictionary } from "@/types";
import { Button } from "../Button";

type SaveToAccountProps = {
  birth: BirthDetails;
  /** Name for the saved chart (the person's name, or the date). */
  label: string;
  labels: UiDictionary["tools"]["actions"];
  locale: Locale;
};

/**
 * "Save to my account" beside a result. Signed in: the chart is saved at
 * once. Signed out: the visitor goes to sign in and comes straight back to
 * this chart (its details are in the address), ready to tap again.
 * supabase-js loads only when the button is used.
 */
export function SaveToAccount({ birth, label, labels, locale }: SaveToAccountProps) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");

  const save = async () => {
    setState("busy");
    try {
      const { data } = await (await getSupabase()).auth.getSession();
      if (!data.session) {
        const next = `${window.location.pathname}${window.location.hash}`;
        router.push(`${localizedHref(locale, "/account/")}?next=${encodeURIComponent(next)}`);
        return;
      }
      await saveKundli(label, birth);
      setState("saved");
    } catch {
      setState("error");
    }
  };

  return (
    <>
      <Button variant="ghost" onClick={save} disabled={state === "busy" || state === "saved"}>
        {state === "busy" ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : state === "saved" ? (
          <BookmarkCheck className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden />
        ) : (
          <BookmarkPlus className="size-4" aria-hidden />
        )}
        {state === "busy" ? labels.savingToAccount : state === "saved" ? labels.savedToAccount : labels.saveToAccount}
      </Button>
      {state === "error" ? (
        <p role="status" className="w-full text-sm text-red-700 dark:text-red-300">
          {labels.saveToAccountError}
        </p>
      ) : null}
    </>
  );
}
