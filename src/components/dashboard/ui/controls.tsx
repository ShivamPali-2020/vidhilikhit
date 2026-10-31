"use client";

import { m } from "motion/react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Spoken name, when no visible label points at it. */
  label: string;
  disabled?: boolean;
  className?: string;
};

/** An on/off switch: gold when on, the knob gliding across. */
export function Switch({ checked, onChange, label, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-300",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-primary" : "bg-border",
        className,
      )}
    >
      <m.span
        className="size-6 rounded-full bg-surface shadow-sm"
        animate={{ x: checked ? 20 : 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 34 }}
      />
    </button>
  );
}

type Choice<T extends string | number> = { value: T; label: string };

type ChoiceChipsProps<T extends string | number> = {
  /** Spoken name of the group. */
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
  className?: string;
};

/**
 * One choice from a short list, as a row of pills (a radio group): the picked
 * one filled. Wraps onto more lines on narrow screens.
 */
export function ChoiceChips<T extends string | number>({ label, value, choices, onChange, className }: ChoiceChipsProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {choices.map((choice) => {
        const picked = choice.value === value;
        return (
          <label
            key={String(choice.value)}
            className={cn(
              "relative inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors duration-200",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
              picked ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={picked} onChange={() => onChange(choice.value)} />
            {choice.label}
          </label>
        );
      })}
    </div>
  );
}

type SegmentedProps<T extends string> = {
  label: string;
  value: T;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
};

/** Two or three modes side by side, the picked one on a raised tile. */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-grid auto-cols-fr grid-flow-col rounded-full bg-subtle p-1">
      {options.map((option) => {
        const picked = option.value === value;
        return (
          <label
            key={option.value}
            className="relative flex h-9 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
          >
            <input type="radio" name={name} className="sr-only" checked={picked} onChange={() => onChange(option.value)} />
            {picked ? (
              <m.span
                className="absolute inset-0 rounded-full bg-surface shadow-sm"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 480, damping: 36 }}
              />
            ) : null}
            <span className={cn("relative", picked ? "text-fg" : "text-muted")}>{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}

/** A titled card of the dashboard's pages, with an optional line under the title and actions on the right. */
export function Panel({
  title,
  text,
  actions,
  children,
  className,
  id,
}: {
  title: string;
  text?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className={cn("rounded-3xl border border-border bg-surface p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="font-display text-lg font-semibold text-fg">
            {title}
          </h2>
          {text ? <p className="mt-1 max-w-prose text-sm text-muted">{text}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}
