"use client";

import { useState } from "react";
import Spinner from "@/components/ui/Spinner";
import { fileUrl } from "@/services/http";
import type { Part } from "@/types/saree";
import PartGlyph from "./PartGlyph";

interface Props {
  part: Part;
  label: string;
  hint: string;
  optional?: boolean;
  /** Shown in the corner: the slot's place in the upload order. */
  number: number;
  /** The prepared fabric, once uploaded. */
  swatch?: string;
  adjusted: boolean;
  canAdjust: boolean;
  busy: boolean;
  onPick: () => void;
  onDropFile: (file: File) => void;
  onView: () => void;
  onAdjust: () => void;
}

const PILL =
  "flex flex-1 items-center justify-center gap-1.5 rounded-full bg-night/75 py-2 text-[0.68rem] font-medium tracking-[0.12em] text-cream uppercase shadow-lg backdrop-blur-sm transition hover:bg-kumkum focus-visible:bg-kumkum";

/** One upload slot: empty (click or drop a photo), or the prepared fabric with View, Adjust and Replace. */
export default function PartTile({ part, label, hint, optional, number, swatch, adjusted, canAdjust, busy, onPick, onDropFile, onView, onAdjust }: Props) {
  const [over, setOver] = useState(false);
  const name = label.toLowerCase();

  return (
    <li>
      <div
        aria-busy={busy}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files?.[0];
          // Any file goes through, so an unsupported type gets the server's message instead of nothing.
          if (file) onDropFile(file);
        }}
        // Desktop: sized to the screen, so the intro and all of step 1 fit in the first view.
        className={`group relative flex aspect-[4/5] flex-col overflow-hidden rounded-sm border bg-paper transition lg:aspect-auto lg:h-[clamp(13rem,calc(100svh-37rem),26rem)] ${
          swatch ? "border-line" : "border-dashed border-haldi/70 hover:border-kumkum"
        } ${over ? "border-kumkum ring-2 ring-haldi/40" : ""}`}
      >
        {swatch ? (
          <button type="button" onClick={onView} aria-label={`View ${name} photo large`} className="h-full w-full cursor-zoom-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fileUrl(swatch)} alt={`${label} fabric`} className="h-full w-full object-cover" />
          </button>
        ) : (
          <button type="button" onClick={onPick} aria-label={`Upload ${name} photo`} className="flex flex-1 cursor-pointer flex-col items-center justify-center px-4 text-center">
            <PartGlyph part={part} />
            <span className="mt-4 font-display text-xl">Add {name}</span>
            <span className="mt-1 text-xs text-muted">{hint}</span>
          </button>
        )}

        <span className="absolute top-3 left-3 rounded-full bg-paper/90 px-2.5 py-0.5 text-xs font-semibold text-kumkum tabular-nums">{String(number).padStart(2, "0")}</span>

        {swatch && !busy && (
          <>
            <span className="pointer-events-none absolute inset-0 bg-night/0 transition group-hover:bg-night/25" aria-hidden />
            <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1 rounded-full bg-night/70 px-2.5 py-1 text-[0.6rem] tracking-[0.14em] text-cream uppercase backdrop-blur-sm transition group-hover:bg-kumkum">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
              View
            </span>
            <div className="absolute inset-x-3 bottom-3 flex gap-2">
              {canAdjust && (
                <button type="button" onClick={onAdjust} aria-label={`Adjust ${name} photo`} className={PILL}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                    <path d="M6 2v16h16M2 6h16v16" />
                  </svg>
                  Adjust
                </button>
              )}
              <button type="button" onClick={onPick} aria-label={`Replace ${name} photo`} className={PILL}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                  <path d="M3 12a9 9 0 0115.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 01-15.5 6.3L3 16M3 21v-5h5" />
                </svg>
                Replace
              </button>
            </div>
          </>
        )}

        {busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-paper/85 backdrop-blur-[2px]" role="status">
            <Spinner className="h-9 w-9" />
            <span className="mt-3 text-xs tracking-[0.16em] text-kumkum uppercase">Preparing fabric</span>
          </div>
        )}
      </div>
      <p className="mt-2.5 flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted">{swatch ? (adjusted ? "Added, adjusted" : "Added") : optional ? "Optional" : "Required"}</span>
      </p>
    </li>
  );
}
