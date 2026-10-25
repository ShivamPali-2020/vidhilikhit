"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Open/close state for a field's popover panel (date and time pickers).
 * Closes on Escape (focus goes back to the trigger) and on a click or tap
 * outside the wrapper.
 */
export function usePopover<Trigger extends HTMLElement = HTMLButtonElement>() {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<Trigger>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  /** Close and return focus to the trigger (after choosing a value). */
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return { open, setOpen, close, wrapperRef, triggerRef };
}
