"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { MotionProvider } from "../motion/MotionProvider";

/**
 * Browser-side providers wrapped around every page.
 *
 * Theme: dark ("Midnight") until the visitor picks light with `ThemeToggle`;
 * their pick is remembered. The device setting isn't followed. `next-themes`
 * sets the `dark` class before the first paint, so there is no flash of the
 * wrong theme on static pages.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      <MotionProvider>{children}</MotionProvider>
    </ThemeProvider>
  );
}
