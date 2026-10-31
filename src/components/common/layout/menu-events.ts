/**
 * The menu sheet lives in the header; the phone tab bar's "Menu" button opens
 * it with this event, so the two stay separate components.
 */
const OPEN_MENU = "vl:open-menu";

export const openMenu = (): void => {
  window.dispatchEvent(new Event(OPEN_MENU));
};

/** Calls `onOpen` whenever something asks for the menu; returns the unsubscribe. */
export const onOpenMenu = (onOpen: () => void): (() => void) => {
  window.addEventListener(OPEN_MENU, onOpen);
  return () => window.removeEventListener(OPEN_MENU, onOpen);
};
