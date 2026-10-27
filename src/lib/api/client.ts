import { getPublicEnv } from "@/config/env";
import type { ApiErrorBody, HealthResponse, WelcomeResponse } from "@/types";

/** Error thrown when the backend answers with a non-2xx status. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Calls the backend. The base URL is the single `NEXT_PUBLIC_API_URL` setting,
 * so moving the backend (e.g. to Node.js or Next.js) only changes that value.
 */
const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${getPublicEnv().apiUrl}${path}`, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  const body: unknown = await response.json();
  if (!response.ok) {
    const error = (body as ApiErrorBody).error;
    throw new ApiError(response.status, error?.code ?? "unknown", error?.message ?? response.statusText);
  }
  return body as T;
};

/** Typed backend calls used by the website. */
export const api = {
  /** Checks the backend is reachable. */
  health: () => request<HealthResponse>("/health"),
  /** Asks for the welcome email (it goes once per account); `token` is the visitor's access token. */
  welcome: (token: string) =>
    request<WelcomeResponse>("/account/welcome", { method: "POST", headers: { Authorization: `Bearer ${token}` } }),
};
