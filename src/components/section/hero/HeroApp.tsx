"use client";

import { useSyncExternalStore } from "react";
import { InstallApp } from "@/components/common/app/InstallApp";
import { getInstallState, subscribeInstall, type InstallState } from "@/lib/app/install";
import { cn } from "@/lib/utils/cn";
import type { AppLabels, HeroContent } from "@/types";

type HeroAppProps = {
  content: NonNullable<HeroContent["app"]>;
  labels: AppLabels;
  className?: string;
};

/** In the page's HTML the strip is shown; the installed app hides it with CSS from the first paint. */
const serverState = (): InstallState => "steps";

/**
 * The "Get the app" strip under the hero's stats: the app icon, a line on
 * what the app is and the button (the browser's install window, or the steps
 * sheet). It's in the page's HTML, so nothing moves when the script loads;
 * inside the installed app it's hidden by CSS from the first paint, and it
 * goes away once the visitor installs, or as the script loads where the
 * site can't be installed or is on the device already (`InstallState`); for
 * a browser that installs only once it offers its own window (Opera on a
 * computer…), it comes back when it does.
 */
export function HeroApp({ content, labels, className }: HeroAppProps) {
  const state = useSyncExternalStore(subscribeInstall, getInstallState, serverState);
  if (state === "installed" || state === "unavailable") return null;

  return (
    <div
      className={cn(
        "flex w-full max-w-xl flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl border border-border/80 bg-surface/80 p-3 text-left shadow-[0_20px_50px_-35px_rgb(var(--c-primary)/0.5)] backdrop-blur sm:pr-4 [@media(display-mode:standalone)]:hidden",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 48px app icon; images are unoptimised in the static export */}
      <img src="/app/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-2xl shadow-sm ring-1 ring-accent/30" />
      <div className="min-w-0 flex-1 basis-44">
        <p className="text-sm font-semibold text-fg">{content.title}</p>
        {/* Phones and tablets / computers (a mouse or trackpad): chosen by CSS, so the right line is there from the first paint. */}
        <p className="mt-0.5 text-xs leading-snug text-muted">
          <span className={cn(content.textComputer && "[@media(hover:hover)_and_(pointer:fine)]:hidden")}>{content.text}</span>
          {content.textComputer ? <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">{content.textComputer}</span> : null}
        </p>
      </div>
      <InstallApp labels={labels} beforeLoad className="h-10 px-4 max-sm:w-full" />
    </div>
  );
}
