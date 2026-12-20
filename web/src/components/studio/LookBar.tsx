"use client";

import { useEffect, useRef, useState } from "react";
import type { Look } from "@/lib/api";

export const DEFAULT_LOOK: Look = { bg_hex: "EFE8DF", brightness: 1, folds: 1, shadow: 0.5, pattern: 1 };

const BACKGROUNDS = [
  { hex: "EFE8DF", name: "Ivory" },
  { hex: "D9D2C7", name: "Stone" },
  { hex: "F1DEDA", name: "Blush" },
  { hex: "DDE3D6", name: "Sage" },
  { hex: "FFFFFF", name: "White" },
  { hex: "2B2724", name: "Charcoal" },
];

// `drawn`: only the built-in drape draws the fabric itself; the AI drape sets its own motifs and folds.
const SLIDERS: { key: Exclude<keyof Look, "bg_hex">; label: string; hint: string; min: number; max: number; step: number; drawn?: boolean }[] = [
  { key: "pattern", label: "Motif size", hint: "How big the saree's motifs look on the model", min: 0.5, max: 2, step: 0.05, drawn: true },
  { key: "folds", label: "Fold depth", hint: "How strongly the fabric follows the drape's folds and shadows", min: 0, max: 2, step: 0.05, drawn: true },
  { key: "brightness", label: "Brightness", hint: "Lighter or darker fabric", min: 0.7, max: 1.3, step: 0.02 },
  { key: "shadow", label: "Floor shadow", hint: "The soft shadow under the model", min: 0, max: 1, step: 0.05 },
];

export default function LookBar({ look, onChange, ai = false }: { look: Look; onChange: (look: Look) => void; ai?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const sliders = ai ? SLIDERS.filter((s) => !s.drawn) : SLIDERS;
  const bgName = BACKGROUNDS.find((b) => b.hex === look.bg_hex)?.name ?? "Custom";

  // The adjustments open as a pop-over; a click elsewhere or Esc closes it.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex flex-wrap items-end gap-x-5 gap-y-3">
      <div className="flex flex-wrap items-center gap-2 p-1" role="radiogroup" aria-label="Background">
        <span className="eyebrow w-full pb-1">
          Background <span className="font-normal tracking-normal text-muted normal-case">· {bgName}</span>
        </span>
        {BACKGROUNDS.map((b) => (
          <button
            key={b.hex}
            role="radio"
            aria-checked={look.bg_hex === b.hex}
            aria-label={b.name}
            title={b.name}
            onClick={() => onChange({ ...look, bg_hex: b.hex })}
            className={`h-7 w-7 rounded-full border transition ${
              look.bg_hex === b.hex ? "border-ink ring-2 ring-kumkum ring-offset-2 ring-offset-paper" : "border-line"
            }`}
            style={{ background: `#${b.hex}` }}
          />
        ))}
        <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-line" title="Custom colour">
          <span className="sr-only">Custom background colour</span>
          <span
            aria-hidden
            className="absolute inset-0"
            style={{ background: "conic-gradient(#e8a3a3, #e8d9a3, #a3e8b4, #a3cfe8, #c9a3e8, #e8a3a3)" }}
          />
          <input
            type="color"
            value={`#${look.bg_hex}`}
            onChange={(e) => onChange({ ...look, bg_hex: e.target.value.slice(1).toUpperCase() })}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>

      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`mb-0.5 flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition hover:border-kumkum hover:text-kumkum ${
          open ? "border-kumkum text-kumkum" : "border-line text-ink"
        }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="18" r="2" />
        </svg>
        Adjust look
      </button>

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
