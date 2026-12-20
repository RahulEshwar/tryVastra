"use client";

import { useRef, useState } from "react";
import Button from "@/components/ui/Button";
import { useDismiss } from "@/hooks/useDismiss";
import type { LookSettings } from "@/types/render";
import { BACKGROUNDS, DEFAULT_LOOK, LOOK_SLIDERS } from "../constants";

interface Props {
  look: LookSettings;
  onChange: (look: LookSettings) => void;
  /** AI drape: hide the sliders only the built-in engine uses. */
  ai?: boolean;
}

/** Background colours, and "Adjust look", which opens the sliders as a pop-over. */
export default function LookBar({ look, onChange, ai = false }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(root, open, () => setOpen(false));
  const sliders = ai ? LOOK_SLIDERS.filter((s) => !s.drawn) : LOOK_SLIDERS;
  const bgName = BACKGROUNDS.find((b) => b.hex === look.bg_hex)?.name ?? "Custom";

  return (
    <div ref={root} className="relative flex flex-wrap items-end gap-x-5 gap-y-3">
      <div className="flex flex-wrap items-center gap-2 p-1" role="radiogroup" aria-label="Background">
        <span className="eyebrow w-full pb-1">
          Background <span className="font-normal tracking-normal text-muted normal-case">· {bgName}</span>
        </span>
        {BACKGROUNDS.map((b) => (
          <button
            key={b.hex}
            type="button"
            role="radio"
            aria-checked={look.bg_hex === b.hex}
            aria-label={b.name}
            title={b.name}
            onClick={() => onChange({ ...look, bg_hex: b.hex })}
            className={`h-7 w-7 rounded-full border transition ${look.bg_hex === b.hex ? "border-ink ring-2 ring-kumkum ring-offset-2 ring-offset-paper" : "border-line"}`}
            style={{ background: `#${b.hex}` }}
          />
        ))}
        <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-line" title="Custom colour">
          <span className="sr-only">Custom background colour</span>
          <span aria-hidden className="absolute inset-0" style={{ background: "conic-gradient(#e8a3a3, #e8d9a3, #a3e8b4, #a3cfe8, #c9a3e8, #e8a3a3)" }} />
          <input
            type="color"
            value={`#${look.bg_hex}`}
            onChange={(e) => onChange({ ...look, bg_hex: e.target.value.slice(1).toUpperCase() })}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>

      <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`mb-0.5 ${open ? "border-kumkum text-kumkum" : ""}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="18" r="2" />
        </svg>
        Adjust look
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Adjust look"
          className="fade-in absolute bottom-full left-0 z-30 mb-3 grid w-[min(22rem,calc(100vw-3rem))] gap-4 rounded-md border border-line bg-paper p-5 shadow-2xl shadow-black/20"
        >
          {sliders.map((s) => (
            <label key={s.key} className="block text-sm" title={s.hint}>
              <span className="flex justify-between text-muted">
                {s.label}
                <span className="tabular-nums text-ink">{look[s.key].toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={look[s.key]}
                onChange={(e) => onChange({ ...look, [s.key]: +e.target.value })}
                className="mt-2 w-full accent-[var(--kumkum)]"
              />
              <span className="mt-0.5 block text-[0.7rem] text-muted">{s.hint}</span>
            </label>
          ))}
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_LOOK, bg_hex: look.bg_hex })}
            className="justify-self-start text-xs text-muted underline underline-offset-4 hover:text-ink"
          >
            Reset adjustments
          </button>
        </div>
      )}
    </div>
  );
}
