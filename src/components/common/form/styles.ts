/**
 * Shared look of form controls (contact composer, tool forms), so every
 * field on the site has the same height, border and focus ring.
 */
export const fieldClass =
  "mt-1.5 w-full rounded-2xl border border-border bg-bg px-4 py-3 text-fg placeholder:text-muted/70 [&:not(textarea)]:h-12 " +
  "transition-colors focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 " +
  "aria-[invalid=true]:border-red-600 dark:aria-[invalid=true]:border-red-400";

/** Label above a field. */
export const labelClass = "block text-sm font-medium text-fg";

/** Small help or error line under a field. */
export const hintClass = "mt-1.5 text-xs text-muted";

/** A button that opens a picker, looking like a text field (date and time pickers). */
export const triggerClass =
  "mt-1.5 flex h-12 w-full items-center gap-3 rounded-2xl border border-border bg-bg px-4 text-left text-fg " +
  "transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 " +
  "aria-expanded:border-accent-ink aria-expanded:ring-2 aria-expanded:ring-accent/40 " +
  // Buttons can't carry aria-invalid; the error is announced through aria-describedby.
  "data-[invalid=true]:border-red-600 dark:data-[invalid=true]:border-red-400";

/**
 * The panel a picker opens: floating under its field from `sm` up, a sheet
 * sliding up from the bottom of the screen on phones (above the bottom
 * navigation), so it never opens off-screen or makes the page scroll.
 */
export const panelClass =
  "absolute top-full z-40 mt-2 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-3xl border border-border bg-surface p-4 " +
  "shadow-[0_24px_60px_-20px_rgb(var(--c-primary)/0.45)] motion-safe:animate-rise motion-safe:[animation-duration:250ms] " +
  "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:z-[60] max-sm:mt-0 max-sm:w-auto max-sm:max-w-none " +
  "max-sm:rounded-b-none max-sm:px-5 max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] max-sm:pt-3";

/** Dims the page behind a picker's phone sheet; a tap on it closes the sheet. */
export const sheetBackdropClass = "fixed inset-0 z-[55] bg-brand-indigo/40 backdrop-blur-[2px] sm:hidden";

/**
 * A native select. Text is 16px, because iPhones zoom (and jump the page)
 * into any smaller field that gets focus; phones show their own wheel.
 */
export const selectClass =
  "h-12 w-full cursor-pointer appearance-none truncate rounded-2xl border border-border bg-bg pl-3 pr-7 text-base text-fg " +
  "transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 " +
  "aria-[invalid=true]:border-red-600 dark:aria-[invalid=true]:border-red-400 dark:[color-scheme:dark]";

/** A smaller native select inside a picker panel (month, year); 16px on phones for the same reason. */
export const pickerSelectClass =
  "h-10 w-full cursor-pointer appearance-none truncate rounded-xl border border-border bg-bg pl-2.5 pr-7 text-base font-medium text-fg sm:text-sm " +
  "transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 dark:[color-scheme:dark]";
