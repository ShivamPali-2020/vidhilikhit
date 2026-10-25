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
