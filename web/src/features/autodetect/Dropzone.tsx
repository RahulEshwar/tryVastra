"use client";

import { useRef, useState } from "react";
import Spinner from "@/components/ui/Spinner";
import { IMAGE_TYPES as ACCEPT } from "@/features/studio/constants";

/** Auto mode (hidden): drop one photo of the whole saree. */
export default function Dropzone({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (files: FileList | null) => {
    const file = files?.[0];
    if (file && ACCEPT.split(",").includes(file.type)) onFile(file);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Upload a photo of your saree"
      aria-busy={busy}
      onClick={() => !busy && inputRef.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !busy && inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!busy) take(e.dataTransfer.files);
      }}
      className={`group flex min-h-[19rem] cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed px-6 py-12 text-center transition ${
        over ? "border-gold bg-paper" : "border-gold/50 bg-paper/60 hover:border-kumkum hover:bg-paper"
      }`}
    >
      <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => take(e.target.files)} />
      {busy ? (
        <>
          <Spinner className="h-10 w-10" />
          <p className="mt-6 font-display text-2xl">Reading the weave…</p>
          <p className="mt-2 text-sm text-muted">Finding the body, pallu, border and blouse</p>
        </>
      ) : (
        <>
          <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden className="text-haldi">
            <rect x="6" y="8" width="32" height="28" rx="2" stroke="currentColor" strokeWidth="1.2" />
            <path d="M6 30l9-9 7 7 5-5 11 11" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="29" cy="16" r="3" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <p className="mt-6 font-display text-[1.9rem] leading-tight">Drop a photo of your saree</p>
          <p className="mt-2 text-sm text-muted">
            or <span className="text-ink underline decoration-haldi underline-offset-4">browse your files</span>
          </p>
          <p className="mt-8 max-w-sm text-xs leading-relaxed text-muted">
            Best results: a flat, evenly lit photo showing the body, pallu and border. PNG, JPG or WebP.
          </p>
        </>
      )}
    </div>
  );
}
