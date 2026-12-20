"use client";

import type { ReactNode } from "react";
import { useModal } from "@/hooks/useModal";

/** A full-screen dark dialog (viewers and editors). The page behind stops scrolling; Esc closes. */
export default function Overlay({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useModal(onClose);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fade-in fixed inset-0 z-50 flex flex-col bg-night/95 text-cream">
      {children}
    </div>
  );
}

/** The round × in an overlay's top bar. */
export function CloseButton({ onClose, label = "Close", buttonRef }: { onClose: () => void; label?: string; buttonRef?: React.Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClose}
      aria-label={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cream/30 text-xl transition hover:border-cream hover:bg-cream/10"
    >
      ×
    </button>
  );
}
