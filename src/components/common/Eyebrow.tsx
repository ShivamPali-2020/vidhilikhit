import { Sparkle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type EyebrowProps = { children: ReactNode; className?: string };

/**
 * Small gold label above a heading. Letter-spacing applies to English only -
 * spacing out Devanagari letters breaks the headline (shirorekha) joining them.
 */
export function Eyebrow({ children, className }: EyebrowProps) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 text-sm font-semibold text-accent-ink [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.18em]",
        className,
      )}
    >
      <Sparkle className="size-3.5 shrink-0 fill-current" aria-hidden />
      {children}
    </p>
  );
}
