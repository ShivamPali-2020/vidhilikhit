"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { AppSetup } from "../app/AppSetup";
import { MotionProvider } from "../motion/MotionProvider";

/**
 * Browser-side providers wrapped around every page.
 *
 * Theme: each device starts dark on laptops and light ("Dawn") on phones and
 * tablets (`deviceThemeScript` in the layouts' `<head>` saves it on the first
 * visit); the visitor's pick with `ThemeToggle` is remembered. The device's
 * light/dark setting isn't followed. `next-themes` sets the `dark` class
 * before the first paint, so there is no flash of the wrong theme on static
 * pages; light is its fallback when storage is blocked.
 *
 * App: the install prompt and the notifications' service worker (`AppSetup`).
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
      <AppSetup />
      <MotionProvider>{children}</MotionProvider>
    </ThemeProvider>
  );
}
