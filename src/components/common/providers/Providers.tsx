"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { MotionProvider } from "../motion/MotionProvider";

/**
 * Browser-side providers wrapped around every page.
 *
 * Theme: follows the device by default (`system`). `ThemeToggle` only offers
 * light and dark; once the visitor picks one it is remembered. `next-themes` sets the `dark` class before the first paint, so
 * there is no flash of the wrong theme on static pages.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <MotionProvider>{children}</MotionProvider>
    </ThemeProvider>
  );
}
