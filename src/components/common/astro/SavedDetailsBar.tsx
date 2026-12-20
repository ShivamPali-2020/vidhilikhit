import { Eraser, History } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";

type SavedDetailsBarProps = {
  /** The form was filled from this device: say so. */
  restored: boolean;
  /** Said instead of the usual "Welcome back" line (e.g. Kundli Milan filling in your own side). */
  message?: string;
  labels: UiDictionary["tools"]["saved"];
  onClear: () => void;
  /** With the welcome line: a quiet "Have a question about it? Ask Siddhesh" nudge (`AskLink`). */
  ask?: ReactNode;
  className?: string;
};

/**
 * Top of a tool form that has details in it: "Welcome back! Your last
 * details are filled in." when they came from this device, and always a
 * "Clear details" button that forgets them. A returning visitor also sees
 * `ask`, a quiet nudge to ask Siddhesh about their result.
 */
export function SavedDetailsBar({ restored, message, labels, onClear, ask, className }: SavedDetailsBarProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 text-sm",
        restored && "rounded-2xl bg-accent/10 py-2 pl-4 pr-2",
        className,
      )}
    >
      {restored ? (
        <p className="flex items-center gap-2 text-fg">
          <History className="size-4 shrink-0 text-accent-ink" aria-hidden />
          {message ?? labels.restored}
        </p>
      ) : null}
      {restored && ask ? ask : null}
      <button
        type="button"
        onClick={onClear}
        className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Eraser className="size-4" aria-hidden />
        {labels.clear}
      </button>
    </div>
  );
}
