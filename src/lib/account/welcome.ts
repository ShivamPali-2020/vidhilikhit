import { api } from "@/lib/api/client";

/** Accounts this device has already asked about (the answer never changes after that). */
const ASKED = "vl-welcomed";

/**
 * After signing in, asks the backend to send the welcome email. The backend
 * and database make sure it goes only once per account; this device stops
 * asking once it has an answer. Failures are quiet: the next visit asks again.
 */
export const askForWelcome = async (userId: string, accessToken: string): Promise<void> => {
  try {
    if (window.localStorage.getItem(ASKED) === userId) return;
  } catch {
    // Storage blocked: ask anyway; the backend sends only once.
  }
  try {
    await api.welcome(accessToken);
    window.localStorage.setItem(ASKED, userId);
  } catch {
    // Not set up yet, offline, or the email failed: try again next time.
  }
};
