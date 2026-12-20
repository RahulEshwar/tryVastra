"use client";

import { useRef } from "react";
import Spinner from "@/components/ui/Spinner";
import { IMAGE_TYPES } from "@/features/studio/constants";
import { fileUrl } from "@/services/http";
import type { BlouseSource, Part, Saree } from "@/types/saree";

const PARTS: { part: Part; label: string }[] = [
  { part: "body", label: "Body" },
  { part: "pallu", label: "Pallu" },
  { part: "border", label: "Border" },
  { part: "blouse", label: "Blouse" },
];

const BLOUSE_OPTIONS: { value: Exclude<BlouseSource, "custom">; label: string }[] = [
  { value: "pallu", label: "Pallu" },
  { value: "body", label: "Body" },
  { value: "border", label: "Border colour" },
];

interface Props {
  saree: Saree;
  busy: boolean;
  uploading: Part | null;
  onSwap: () => void;
  onBlouse: (source: Exclude<BlouseSource, "custom">) => void;
  onReplace: (part: Part, file: File) => void;
  onNew: () => void;
}

/** Auto mode (hidden): the parts found in the photo, with swap, blouse source and replace. */
export default function SareeParts({ saree, busy, uploading, onSwap, onBlouse, onReplace, onNew }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const replacing = useRef<Part | null>(null);

  const pickFor = (part: Part) => {
    replacing.current = part;
    inputRef.current?.click();
  };

  return (
    <div className="flex flex-col gap-6 rounded-sm border border-line bg-paper p-5 sm:flex-row sm:items-start">
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_TYPES}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && replacing.current) onReplace(replacing.current, file);
        }}
      />

      {saree.photo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={fileUrl(saree.photo_url)}
          alt="Your saree photo"
          className="h-40 w-32 shrink-0 self-center rounded-sm object-cover sm:self-auto"
        />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <p className="eyebrow">Detected from your photo</p>
          <button onClick={onNew} disabled={busy} className="text-xs text-muted underline underline-offset-4 hover:text-ink">
            Use another saree
          </button>
        </div>

        <ul className="mt-4 grid grid-cols-4 gap-3 sm:max-w-md">
          {PARTS.map(({ part, label }) => (
            <li key={part}>
              <button
                onClick={() => pickFor(part)}
                disabled={busy}
                title={`Replace ${label.toLowerCase()} with a close-up photo`}
                className="group relative block aspect-square w-full overflow-hidden rounded-sm border border-line"
              >
                {saree.swatches[part] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl(saree.swatches[part])} alt={`${label} fabric`} className="h-full w-full object-cover" />
                )}
                {uploading === part ? (
                  <span role="status" className="absolute inset-0 flex items-center justify-center bg-paper/85">
                    <Spinner className="h-6 w-6" label="Preparing fabric" />
                  </span>
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center bg-night/55 text-[0.65rem] font-medium tracking-[0.15em] text-cream uppercase opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    Replace
                  </span>
                )}
              </button>
              <span className="mt-1.5 block text-center text-xs text-muted">{label}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <button
            onClick={onSwap}
            disabled={busy}
            className="text-ink underline decoration-haldi underline-offset-4 hover:text-kumkum disabled:opacity-50"
          >
            Swap body &amp; pallu
          </button>
          <div className="flex items-center gap-2" role="radiogroup" aria-label="Blouse fabric">
            <span className="text-muted">Blouse matches</span>
            <div className="flex rounded-full border border-line p-0.5">
              {BLOUSE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  role="radio"
                  aria-checked={saree.blouse_source === o.value}
                  disabled={busy}
                  onClick={() => onBlouse(o.value)}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    saree.blouse_source === o.value ? "bg-kumkum text-cream" : "text-muted hover:text-ink"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">Tap a swatch to replace it with a close-up photo of that part.</p>
      </div>
    </div>
  );
}
