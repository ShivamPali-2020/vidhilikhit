"use client";

import dynamic from "next/dynamic";

/**
 * The "Today in the Sky" strip in its own chunk: still rendered into the page's HTML, but its code
 * downloads only on pages that show it (the section registry is shared by every page).
 */
export const SkyTodayStripLazy = dynamic(() => import("./SkyTodayStrip").then((m) => m.SkyTodayStrip));
