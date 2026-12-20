"use client";

export type Mode = "manual" | "auto";

const OPTIONS: { value: Mode; label: string; hint: string }[] = [
  { value: "manual", label: "Upload each part", hint: "Body, border, pallu and blouse photos" },
  { value: "auto", label: "Auto-detect", hint: "One photo of the whole saree" },
];

export default function ModeSwitch({ mode, onChange, disabled }: { mode: Mode; onChange: (m: Mode) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="How to add your saree" className="inline-flex rounded-full border border-line bg-paper p-1">
      {OPTIONS.map((o) => {
        const active = mode === o.value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            disabled={disabled}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm transition disabled:opacity-50 ${
              active ? "bg-kumkum text-cream shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {o.value === "auto" && (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className={active ? "text-haldi" : "text-kumkum"}>
                <path d="M7 0l1.6 5.4L14 7l-5.4 1.6L7 14l-1.6-5.4L0 7l5.4-1.6z" fill="currentColor" />
              </svg>
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
