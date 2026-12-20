"use client";

import { useRef, useState } from "react";
import { fileUrl, WHOLE_PHOTO, type Crop, type Part, type Saree } from "@/lib/api";
import CropEditor from "./CropEditor";
import Lightbox from "./Lightbox";

const ACCEPT = "image/png,image/jpeg,image/webp";

const SLOTS: { part: Part; label: string; hint: string; optional?: boolean }[] = [
  { part: "body", label: "Body", hint: "A close-up of the main fabric" },
  { part: "border", label: "Border", hint: "The zari edge", optional: true },
  { part: "pallu", label: "Pallu", hint: "The decorated end, flat", optional: true },
  { part: "blouse", label: "Blouse", hint: "The blouse piece", optional: true },
];

/** Line-art glyph for each part, drawn like a swatch card. */
function Glyph({ part }: { part: Part }) {
  const common = { stroke: "currentColor", strokeWidth: 1.1, fill: "none" } as const;
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden className="text-haldi">
      <rect x="5" y="5" width="36" height="36" rx="1.5" {...common} />
      {part === "body" &&
        [13, 23, 33].flatMap((x) =>
          [14, 26, 38].map((y) => <path key={`${x}${y}`} d={`M${x} ${y - 4}c2 2 2 4 0 6c-2-2-2-4 0-6z`} {...common} />),
        )}
      {part === "border" && (
        <>
          <path d="M5 33h36M5 37h36" {...common} />
          {[9, 15, 21, 27, 33, 39].map((x) => (
            <path key={x} d={`M${x} 33l2 2-2 2-2-2z`} {...common} />
          ))}
        </>
      )}
      {part === "pallu" && (
        <>
          <path d="M5 26h36M5 29h36M5 32h36" {...common} />
          {[11, 19, 27, 35].map((x) => (
            <path key={x} d={`M${x} 41v4`} {...common} />
          ))}
          <path d="M23 10c4 3 4 7 0 10c-4-3-4-7 0-10z" {...common} />
        </>
      )}
      {part === "blouse" && <path d="M15 13l8 5 8-5 6 6-5 4v14H16V23l-5-4z" {...common} />}
    </svg>
  );
}

interface Props {
  saree: Saree | null;
  uploading: Part | null;
  onUpload: (part: Part, file: File) => void;
  onCrop: (part: Part, crop: Crop) => void;
}

const pill =
  "flex flex-1 items-center justify-center gap-1.5 rounded-full bg-night/75 py-2 text-[0.68rem] font-medium tracking-[0.12em] text-cream uppercase shadow-lg backdrop-blur-sm transition hover:bg-kumkum focus-visible:bg-kumkum";

export default function PartUploader({ saree, uploading, onUpload, onCrop }: Props) {
  const inputs = useRef<Partial<Record<Part, HTMLInputElement | null>>>({});
  const [over, setOver] = useState<Part | null>(null);
  const [editing, setEditing] = useState<Part | null>(null);
  const [viewing, setViewing] = useState<Part | null>(null);
  const editingSlot = SLOTS.find((s) => s.part === editing);
  const editingSrc = editing && saree?.sources[editing];
  const pickFor = (part: Part) => !uploading && inputs.current[part]?.click();

  // Large view of one part: the photo as uploaded, and the fabric prepared from it.
  const viewingSlot = SLOTS.find((s) => s.part === viewing);
  const viewItems =
    viewing && viewingSlot
      ? [
          ...(saree?.sources[viewing] ? [{ id: "photo", name: `${viewingSlot.label}: your photo`, url: fileUrl(saree.sources[viewing]) }] : []),
          ...(saree?.swatches[viewing] ? [{ id: "fabric", name: `${viewingSlot.label}: prepared fabric`, url: fileUrl(saree.swatches[viewing]) }] : []),
        ]
      : [];
  const [viewIndex, setViewIndex] = useState(0);
  const openViewer = (part: Part) => {
    setViewIndex(0);
    setViewing(part);
  };

  return (
    <>
    <ol className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {SLOTS.map((slot, i) => {
        const src = saree?.swatches[slot.part];
        const busy = uploading === slot.part;
        const pick = () => pickFor(slot.part);
        return (
          <li key={slot.part}>
            <div
              aria-busy={busy}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(slot.part);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const file = e.dataTransfer.files?.[0];
                // Any file goes through, so an unsupported type gets the server's message instead of nothing.
                if (file && !uploading) onUpload(slot.part, file);
              }}
              // Desktop: sized to the screen, so the intro and all of step 1 fit in the first view.
              className={`group relative flex aspect-[4/5] flex-col overflow-hidden rounded-sm border bg-paper transition lg:aspect-auto lg:h-[clamp(13rem,calc(100svh-37rem),26rem)] ${
                src ? "border-line" : "border-dashed border-haldi/70 hover:border-kumkum"
              } ${over === slot.part ? "border-kumkum ring-2 ring-haldi/40" : ""}`}
            >
              <input
                ref={(el) => {
                  inputs.current[slot.part] = el;
                }}
                type="file"
                accept={ACCEPT}
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onUpload(slot.part, file);
                }}
              />

              {src ? (
                <button type="button" onClick={() => openViewer(slot.part)} aria-label={`View ${slot.label.toLowerCase()} photo large`} className="h-full w-full cursor-zoom-in">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={fileUrl(src)} alt={`${slot.label} fabric`} className="h-full w-full object-cover" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pick}
                  aria-label={`Upload ${slot.label.toLowerCase()} photo`}
                  className="flex flex-1 cursor-pointer flex-col items-center justify-center px-4 text-center"
                >
                  <Glyph part={slot.part} />
                  <span className="mt-4 font-display text-xl">Add {slot.label.toLowerCase()}</span>
                  <span className="mt-1 text-xs text-muted">{slot.hint}</span>
                </button>
              )}

              <span className="absolute top-3 left-3 rounded-full bg-paper/90 px-2.5 py-0.5 font-display text-sm text-kumkum">
                {String(i + 1).padStart(2, "0")}
              </span>

              {src && !busy && (
                <>
                  <span className="pointer-events-none absolute inset-0 bg-night/0 transition group-hover:bg-night/25" aria-hidden />
                  <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1 rounded-full bg-night/70 px-2.5 py-1 text-[0.6rem] tracking-[0.14em] text-cream uppercase backdrop-blur-sm transition group-hover:bg-kumkum">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
                      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                    </svg>
                    View
                  </span>
                  <div className="absolute inset-x-3 bottom-3 flex gap-2">
                    {saree?.sources[slot.part] && (
                      <button type="button" onClick={() => setEditing(slot.part)} aria-label={`Adjust ${slot.label.toLowerCase()} photo`} className={pill}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                          <path d="M6 2v16h16M2 6h16v16" />
                        </svg>
                        Adjust
                      </button>
                    )}
                    <button type="button" onClick={pick} aria-label={`Replace ${slot.label.toLowerCase()} photo`} className={pill}>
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
                  <span className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-kumkum" aria-hidden />
                  <span className="mt-3 text-xs tracking-[0.16em] text-kumkum uppercase">Preparing fabric</span>
                </div>
              )}
            </div>
            <p className="mt-2.5 flex items-baseline justify-between text-sm">
              <span className="font-medium">{slot.label}</span>
              <span className="text-xs text-muted">
                {src ? (saree?.crops[slot.part] ? "Added, adjusted" : "Added") : slot.optional ? "Optional" : "Required"}
              </span>
            </p>
          </li>
        );
      })}
    </ol>
    {editing && editingSlot && editingSrc && (
      <CropEditor
        label={editingSlot.label}
        src={fileUrl(editingSrc)}
        initial={saree?.crops[editing] ?? WHOLE_PHOTO}
        onClose={() => setEditing(null)}
        onSave={(crop) => {
          setEditing(null);
          onCrop(editing, crop);
        }}
      />
    )}
    {viewing && viewItems.length > 0 && (
      <Lightbox
        items={viewItems}
        index={Math.min(viewIndex, viewItems.length - 1)}
        onIndex={setViewIndex}
        onClose={() => setViewing(null)}
        actions={() => (
          <>
            {saree?.sources[viewing] && (
              <button
                onClick={() => {
                  setViewing(null);
                  setEditing(viewing);
                }}
                className="rounded-full border border-cream/30 px-4 py-2 text-sm transition hover:bg-cream/10"
              >
                Adjust
              </button>
            )}
            <button
              onClick={() => {
                setViewing(null);
                pickFor(viewing);
              }}
              className="rounded-full bg-haldi px-4 py-2 text-sm font-semibold text-[#3a0d18] transition hover:bg-[#f0bd47]"
            >
              Replace
            </button>
          </>
        )}
      />
    )}
    </>
  );
}
