"use client";

import { ArrowLeft } from "lucide-react";
import { m } from "motion/react";
import Link from "next/link";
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
  className?: string;
};

/**
 * Two or three modes side by side on laptops/tablets; wraps cleanly into a 2-column
 * segmented pill on compact mobile screens when there are 3+ options so nothing overflows horizontally.
 */
export function Segmented<T extends string>({ label, value, options, onChange, className }: SegmentedProps<T>) {
  const name = useId();
  const multiRow = options.length > 2;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "grid w-full bg-subtle p-1 sm:inline-grid sm:w-auto sm:auto-cols-fr sm:grid-flow-col",
        multiRow ? "grid-cols-2 gap-1 rounded-2xl sm:gap-0 sm:rounded-full" : "grid-cols-2 rounded-full",
        className,
      )}
    >
      {options.map((option) => {
        const picked = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-9 min-w-0 cursor-pointer items-center justify-center px-3 py-1.5 text-center text-sm font-medium leading-tight has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
              multiRow ? "rounded-xl last:odd:col-span-2 sm:rounded-full sm:last:odd:col-span-1 sm:px-4" : "rounded-full sm:px-4",
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={picked} onChange={() => onChange(option.value)} />
            {picked ? (
              <m.span
                className={cn("absolute inset-0 bg-surface shadow-sm", multiRow ? "rounded-xl sm:rounded-full" : "rounded-full")}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 480, damping: 36 }}
              />
            ) : null}
            <span className={cn("relative min-w-0 text-[13px] sm:text-sm", picked ? "text-fg" : "text-muted")}>{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}

/** Back navigation link aligned cleanly at the top of dashboard detail/editor views. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}

/** Consistent top header for dashboard pages: optional back link, title + badge, subtitle, and right-aligned actions. */
export function PageHeader({
  title,
  text,
  badge,
  actions,
  back,
  className,
}: {
  title: ReactNode;
  text?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  className?: string;
}) {
  return (
    <header className={cn("space-y-3", className)}>
      {back ? (
        <div>
          <BackLink href={back.href} label={back.label} />
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-display text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{title}</h1>
            {badge}
          </div>
          {text ? <p className="max-w-2xl text-sm leading-relaxed text-muted sm:text-base">{text}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div> : null}
      </div>
    </header>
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
    <section id={id} aria-labelledby={headingId} className={cn("rounded-3xl border border-border/85 bg-surface p-5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-40">
          <h2 id={headingId} className="font-display text-lg font-semibold text-fg">
            {title}
          </h2>
          {text ? <p className="mt-1 max-w-prose text-sm text-muted">{text}</p> : null}
        </div>
        {actions ? <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}
