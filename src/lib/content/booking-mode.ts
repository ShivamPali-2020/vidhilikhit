/**
 * How clients book, from the content store's `booking` document (Settings →
 * How clients book; docs/booking-payments/SKILL.md → How clients book).
 * Pure and self-contained, so the website's build, the dashboard and the
 * backend read it the same way.
 */

/** The mode a `booking` document holds, or null when it holds none (nothing chosen yet, or unreadable). */
export const bookingModeOf = (document: unknown): "whatsapp" | "online" | null => {
  const mode = typeof document === "object" && document !== null ? (document as { mode?: unknown }).mode : undefined;
  return mode === "whatsapp" || mode === "online" ? mode : null;
};
