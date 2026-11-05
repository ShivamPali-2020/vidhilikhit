"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { AppSetup } from "../app/AppSetup";
import { MotionProvider } from "../motion/MotionProvider";

/**
 * Browser-side providers wrapped around every page.
 *
 * Theme: light ("Dawn") until the visitor picks dark with `ThemeToggle`;
 * their pick is remembered. The device setting isn't followed. `next-themes`
 * sets the `dark` class before the first paint, so there is no flash of the
 * wrong theme on static pages.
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
