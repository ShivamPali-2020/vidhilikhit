import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `false` while rendering on the server and during hydration, `true` after.
 * Use it to render browser-only details (like the saved theme) without a
 * hydration mismatch.
 */
export const useIsClient = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
