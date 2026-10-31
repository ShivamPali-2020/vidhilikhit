"use client";

import { Loader2, ShieldCheck, Sparkles } from "lucide-react";
import type { FormEvent, ReactNode, Ref } from "react";
import type { ToolForm } from "@/lib/content/schema-primitives";
import { cn } from "@/lib/utils/cn";
import { Button } from "../Button";

type ToolFormCardProps = {
  content: ToolForm;
  onSubmit: () => void;
  busy: boolean;
  /** Shown above the button when the calculation failed. */
  error?: string | null;
  /** Shown while calculating. */
  busyLabel: string;
  children: ReactNode;
  ref?: Ref<HTMLFormElement>;
  className?: string;
};

/**
 * The form card every tool starts with: title, fields, a gold submit button
 * and the "nothing leaves your browser" note.
 */
export function ToolFormCard({
  content,
  onSubmit,
  busy,
  error,
  busyLabel,
  children,
  ref,
  className,
}: ToolFormCardProps) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      ref={ref}
      onSubmit={submit}
      noValidate={false}
      className={cn(
        "scroll-mt-28 rounded-[2rem] border border-border bg-surface p-4 shadow-[0_30px_80px_-50px_rgb(var(--c-primary)/0.45)] sm:p-6 md:p-8",
        className,
      )}
    >
      <h2 className="font-display text-2xl font-semibold text-fg md:text-3xl">{content.title}</h2>
      {content.text ? <p className="mt-2 text-muted">{content.text}</p> : null}
      <div className="mt-6">{children}</div>
      <p role="alert" className="mt-4 text-sm text-red-700 empty:hidden dark:text-red-300">
        {error ?? ""}
      </p>
      <Button type="submit" size="lg" disabled={busy} className="mt-6 w-full sm:w-auto">
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
        {busy ? busyLabel : content.submit}
      </Button>
      <p className="mt-4 flex items-start gap-2 text-xs text-muted">
        <ShieldCheck className="mt-px size-4 shrink-0 text-accent-ink" aria-hidden />
        {content.privacy}
      </p>
    </form>
  );
}
