import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { Providers } from "@/components/common/providers/Providers";
import { siteConfig } from "@/config/site.config";
import { fontVariables } from "@/lib/fonts";
import { deviceThemeScript } from "@/lib/theme/device-theme";
import { cn } from "@/lib/utils/cn";
import "../globals.css";

const content = getDashboardContent();

export const metadata: Metadata = {
  title: { default: content.meta.title, template: `%s · ${content.meta.title}` },
  description: content.meta.description,
  // Private: never indexed, and nothing to follow.
  robots: { index: false, follow: false },
  // The same installable app as the website (src/app/manifest.ts).
  appleWebApp: { capable: true, title: siteConfig.name, statusBarStyle: "default" },
};

/**
 * Root layout for Siddhesh's dashboard (`/dashboard/…`, English only). Its
 * own frame instead of the site's header and footer; the shell checks the
 * person is the owner or an admin before showing anything.
 */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    // `suppressHydrationWarning`: the theme class is added before React loads (`deviceThemeScript`, then next-themes).
    // `overflow-x-clip`: the page itself never scrolls sideways on phones.
    <html lang="en" className={cn(fontVariables, "overflow-x-clip")} suppressHydrationWarning>
      <head>
        {/* The device's starting theme (dark on laptops, light on phones), before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: deviceThemeScript }} />
      </head>
      <body className="min-h-dvh bg-bg font-sans text-fg antialiased selection:bg-accent/30">
        <Providers>
          <DashboardShell content={content}>{children}</DashboardShell>
        </Providers>
      </body>
    </html>
  );
}
