import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { selectClass } from "./styles";

export type SelectOption = { value: string; label: string };
export type SelectGroup = { label: string; options: SelectOption[] };

type NativeSelectProps = {
  /** Read out by screen readers (the visible text is the chosen option or the placeholder). */
  label: string;
  value: string;
  options: SelectOption[];
  /** Optional grouped sections (`<optgroup>`), rendered before any ungrouped `options`. */
  groups?: SelectGroup[];
  onChange: (value: string) => void;
  /** Shown, greyed, until something is chosen ("Day", "Month"…). */
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * The browser's own dropdown, styled like the other fields. On phones it opens
 * the system wheel - the quickest way to pick a day, month or year there.
 */
export function NativeSelect({ label, value, options, groups, onChange, placeholder, invalid, disabled, className }: NativeSelectProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className={cn(selectClass, "[&>option]:text-fg", !value && "text-muted/80")}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {groups
          ?.filter((group) => group.options.length > 0)
          .map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
    </div>
  );
}
