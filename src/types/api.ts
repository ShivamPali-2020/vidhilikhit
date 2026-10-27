/**
 * Types shared by the website and the backend (`supabase/functions/`).
 *
 * The backend imports this file directly, so it must stay self-contained:
 * no imports, no `@/` paths, types only.
 */

/** Response of `GET /api/health`. */
export type HealthResponse = {
  ok: true;
  service: "vidhilikhit-api";
  /** Where the backend is running, e.g. "supabase-edge" or "node". */
  runtime: string;
  /** Server time, ISO 8601. */
  time: string;
};

/** Error body returned by every backend route on failure. */
export type ApiErrorBody = {
  ok: false;
  error: {
    /** Stable machine-readable code, e.g. "not_found". */
    code: string;
    /** Human-readable explanation (English). */
    message: string;
  };
};

/**
 * Response of `POST /api/account/welcome` (called after signing in, with the
 * visitor's session). `sent` is false when the welcome already went out, or
 * their email isn't verified yet.
 */
export type WelcomeResponse = {
  ok: true;
  sent: boolean;
};
