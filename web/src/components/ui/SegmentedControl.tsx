import type { ReactNode } from "react";

export interface Segment<T extends string> {
  value: T;
  label: string;
  /** Shown on hover. */
  hint?: string;
  icon?: (active: boolean) => ReactNode;
}

interface Props<T extends string> {
  label: string;
  options: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** A row of choices where exactly one is picked, such as "AI drape | Standard". */
export default function SegmentedControl<T extends string>({ label, options, value, onChange, disabled }: Props<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-line bg-paper p-1">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${
              active ? "bg-kumkum text-cream shadow" : "text-muted hover:text-ink"
            }`}
          >
            {o.icon?.(active)}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
