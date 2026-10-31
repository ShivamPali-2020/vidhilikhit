import type { ApiErrorBody } from "../../../src/types/api.ts";

/** `fetch`, passed in so tests can stand in for Supabase, Razorpay, Google and Resend. */
export type Fetch = typeof fetch;

/** The error body every route returns. */
export const failure = (code: string, message: string): ApiErrorBody => ({ ok: false, error: { code, message } });

/** The access token in an `Authorization: Bearer …` header, or null. */
export const bearerToken = (header: string | undefined): string | null => header?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/** A UUID (booking ids arrive in paths and bodies). */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
