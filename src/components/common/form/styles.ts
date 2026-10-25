/**
 * Shared look of form controls (contact composer, tool forms), so every
 * field on the site has the same height, border and focus ring.
 */
export const fieldClass =
  "mt-1.5 w-full rounded-2xl border border-border bg-bg px-4 py-3 text-fg placeholder:text-muted/70 [&:not(textarea)]:h-12 " +
  "transition-colors focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 " +
  "aria-[invalid=true]:border-red-600 dark:aria-[invalid=true]:border-red-400";

/** Label above a field. */
export const labelClass = "text-sm font-medium text-fg";

/** Small help or error line under a field. */
export const hintClass = "mt-1.5 text-xs text-muted";

/** A button that opens a picker, looking like a text field (date and time pickers). */
export const triggerClass =
  "mt-1.5 flex h-12 w-full items-center gap-3 rounded-2xl border border-border bg-bg px-4 text-left text-fg " +
  "transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 " +
  "aria-expanded:border-accent-ink aria-expanded:ring-2 aria-expanded:ring-accent/40 " +
  // Buttons can't carry aria-invalid; the error is announced through aria-describedby.
  "data-[invalid=true]:border-red-600 dark:data-[invalid=true]:border-red-400";

/** The floating panel under a picker's trigger. */
export const panelClass =
  "absolute top-full z-40 mt-2 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-3xl border border-border bg-surface p-4 " +
  "shadow-[0_24px_60px_-20px_rgb(var(--c-primary)/0.45)] motion-safe:animate-rise motion-safe:[animation-duration:250ms]";

/** A small native select inside a picker (month, year, hour, minute); phones show their own wheel. */
export const pickerSelectClass =
  "h-10 w-full cursor-pointer appearance-none truncate rounded-xl border border-border bg-bg pl-2.5 pr-7 text-sm font-medium text-fg " +
  "transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40";
