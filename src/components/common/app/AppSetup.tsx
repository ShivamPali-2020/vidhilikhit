"use client";

import { useEffect } from "react";
import { startInstallListening } from "@/lib/app/install";
import { registerServiceWorker } from "@/lib/app/service-worker";

// As early as this script loads: the browser's install prompt can come before React is ready.
startInstallListening();

/**
 * The installable app's setup on every page (docs/app/SKILL.md): listens for
 * the browser's install prompt and registers the service worker that shows
 * notifications. Renders nothing.
 */
export function AppSetup() {
  useEffect(() => {
    startInstallListening();
    void registerServiceWorker();
  }, []);
  return null;
}
