"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * A bottom sheet on phones and a centred card on computers (the native
 * dialog: Esc and the backdrop close it), open while mounted. `head` sits
 * before the title (a mark, progress dots); `wide` for forms with tiles;
 * `side` docks it to the right edge on computers, full height, for a list
 * opened beside the page (Insights' numbers), on the cards' surface with the
 * Pulse band's faint gold glow so it reads as part of the page.
 */
export function Sheet({
  title,
  head,
  closeLabel,
  onClose,
  wide = false,
  side = false,
  children,
}: {
  title: string;
  head?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  wide?: boolean;
  side?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={onBackdrop}
      aria-label={title}
      className={cn(
        "fixed inset-x-0 bottom-0 top-auto m-0 max-h-none w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-brand-indigo/45 backdrop:backdrop-blur-[3px]",
        side ? "sm:inset-y-0 sm:left-auto sm:right-0 sm:h-dvh sm:max-w-xl" : cn("sm:inset-0 sm:m-auto sm:h-fit", wide ? "sm:max-w-2xl" : "sm:max-w-md"),
      )}
    >
      <div
        className={cn(
          "max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-[1.75rem] border-t border-border px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-30px_80px_-40px_rgb(var(--c-primary)/0.6)] motion-safe:animate-sheet-up sm:p-6",
          side
            ? "bg-surface bg-[radial-gradient(70%_30%_at_100%_0%,rgb(246_172_11/0.10),transparent_70%)] bg-no-repeat sm:h-full sm:max-h-none sm:rounded-none sm:rounded-l-[1.75rem] sm:border-l sm:border-t-0 sm:motion-safe:animate-sheet-left"
            : "bg-bg sm:rounded-[1.75rem] sm:border sm:motion-safe:animate-rise",
        )}
      >
        <span aria-hidden className="mx-auto block h-1.5 w-10 rounded-full bg-border sm:hidden" />
        <div className="mt-3 flex items-start gap-3 sm:mt-0">
          <div className="min-w-0 flex-1">
            {head}
            <h2 className="font-display text-xl font-semibold text-fg [overflow-wrap:anywhere]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
