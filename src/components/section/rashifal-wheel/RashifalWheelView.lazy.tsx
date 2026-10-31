"use client";

import dynamic from "next/dynamic";

/**
 * The Rashifal wheel in its own chunk: still rendered into the page's HTML, but its code
 * downloads only on pages that show it (the section registry is shared by every page).
 */
export const RashifalWheelViewLazy = dynamic(() => import("./RashifalWheelView").then((m) => m.RashifalWheelView));
