import { cn } from "@/lib/utils/cn";

type LogoVariant = "mark" | "lockup" | "full";

type LogoProps = {
  /**
   * - `mark`: the lotus mandala alone (icons, decoration, loaders).
   * - `lockup`: mandala beside the wordmark (header).
   * - `full`: mandala above the wordmark, as in the original logo.
   */
  variant?: LogoVariant;
  /** Accessible name. Omit for decorative use (the logo is then hidden from screen readers). */
  title?: string;
  className?: string;
  /** Colour classes for the mandala. Defaults to indigo in light mode and gold in dark mode. */
  markClassName?: string;
};

/**
 * The traced logo shapes live once in this cached file (symbols `#mark` and
 * `#wordmark`), so pages reference them instead of repeating ~40 KB of paths.
 */
export const SPRITE = "/brand/logo-sprite.svg";

// Sizes in the traced logo's own units.
export const MARK = 1270;
export const WORDMARK = { width: 3026, height: 691 };
export const LOCKUP = { height: 760, gap: 80 };
// Offsets of the `full` variant match the original 5000×5000 artwork.
const FULL = { height: 2126, markX: 878, wordmarkY: 1435 };

const viewBoxes: Record<LogoVariant, string> = {
  mark: `0 0 ${MARK} ${MARK}`,
  lockup: `0 0 ${LOCKUP.height + LOCKUP.gap + WORDMARK.width} ${LOCKUP.height}`,
  full: `0 0 ${WORDMARK.width} ${FULL.height}`,
};

/**
 * The Vidhilikhit logo as SVG. Shapes use `currentColor`, so the logo follows
 * the theme, and the `<svg>` can be sized, rotated or animated like any element.
 */
export function Logo({ variant = "lockup", title, className, markClassName }: LogoProps) {
  const markColor = markClassName ?? "text-fg dark:text-brand-gold";
  const a11y = title ? { role: "img", "aria-label": title } : { "aria-hidden": true };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBoxes[variant]}
      className={cn("shrink-0", className)}
      {...a11y}
    >
      {title ? <title>{title}</title> : null}
      {variant === "mark" ? (
        <use href={`${SPRITE}#mark`} width={MARK} height={MARK} className={markColor} />
      ) : null}
      {variant === "lockup" ? (
        <>
          <use href={`${SPRITE}#mark`} width={LOCKUP.height} height={LOCKUP.height} className={markColor} />
          <use
            href={`${SPRITE}#wordmark`}
            x={LOCKUP.height + LOCKUP.gap}
            y={(LOCKUP.height - WORDMARK.height) / 2}
            width={WORDMARK.width}
            height={WORDMARK.height}
            className="text-fg"
          />
        </>
      ) : null}
      {variant === "full" ? (
        <>
          <use href={`${SPRITE}#mark`} x={FULL.markX} width={MARK} height={MARK} className={markColor} />
          <use
            href={`${SPRITE}#wordmark`}
            y={FULL.wordmarkY}
            width={WORDMARK.width}
            height={WORDMARK.height}
            className="text-fg"
          />
        </>
      ) : null}
    </svg>
  );
}
