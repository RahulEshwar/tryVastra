"use client";

import { useEffect, useRef, useState } from "react";
import { WHOLE_PHOTO, type Crop } from "@/lib/api";

interface Props {
  label: string;
  src: string;
  initial: Crop;
  onSave: (crop: Crop) => void;
  onClose: () => void;
}

type Handle = "move" | "nw" | "ne" | "sw" | "se";

const MIN = 0.05; // smallest box, as a fraction of the photo
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const PREVIEW = 150;

/** Choose which part of the uploaded photo to use, and turn it, when the automatic cut is wrong. */
export default function CropEditor({ label, src, initial, onSave, onClose }: Props) {
  const [crop, setCrop] = useState<Crop>(initial);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; x: number; y: number; start: Crop } | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // The box and its corners name their handle in data-handle.
  const begin = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle: e.currentTarget.dataset.handle as Handle, x: e.clientX, y: e.clientY, start: crop };
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = stage.current?.getBoundingClientRect();
    if (!d || !box) return;
    const dx = (e.clientX - d.x) / box.width;
    const dy = (e.clientY - d.y) / box.height;
    const s = d.start;
    let { x, y, w, h } = s;
    if (d.handle === "move") {
      x = clamp(s.x + dx, 0, 1 - s.w);
      y = clamp(s.y + dy, 0, 1 - s.h);
    } else {
      if (d.handle.includes("w")) {
        x = clamp(s.x + dx, 0, s.x + s.w - MIN);
        w = s.x + s.w - x;
      } else {
        w = clamp(s.w + dx, MIN, 1 - s.x);
      }
      if (d.handle.includes("n")) {
        y = clamp(s.y + dy, 0, s.y + s.h - MIN);
        h = s.y + s.h - y;
      } else {
        h = clamp(s.h + dy, MIN, 1 - s.y);
      }
    }
    setCrop({ ...s, x, y, w, h });
  };

  const end = () => {
    drag.current = null;
  };

  const turn = (d: number) => setCrop((c) => ({ ...c, rotate: (((c.rotate + d) % 360) + 360) % 360 as Crop["rotate"] }));

  // Preview of the result: the chosen area, turned, fitted into a small square.
  let preview = null;
  if (natural) {
    const pw = crop.w * natural.w;
    const ph = crop.h * natural.h;
    const sideways = crop.rotate % 180 !== 0;
    const k = PREVIEW / Math.max(sideways ? ph : pw, sideways ? pw : ph);
    preview = (
      <div className="flex items-center justify-center bg-ivory" style={{ width: PREVIEW, height: PREVIEW }}>
        <div
          style={{
            width: pw * k,
            height: ph * k,
            backgroundImage: `url(${src})`,
            backgroundSize: `${100 / crop.w}% ${100 / crop.h}%`,
            backgroundPosition: `${crop.w < 1 ? (crop.x / (1 - crop.w)) * 100 : 0}% ${crop.h < 1 ? (crop.y / (1 - crop.h)) * 100 : 0}%`,
            transform: `rotate(${crop.rotate}deg)`,
          }}
        />
      </div>
    );
  }

  const corner = "absolute h-5 w-5 rounded-full border-2 border-kumkum bg-cream shadow touch-none";

  return (
    <div role="dialog" aria-modal="true" aria-label={`Adjust ${label.toLowerCase()} photo`} className="fade-in fixed inset-0 z-50 flex flex-col bg-night/95 text-cream">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div>
          <p className="font-display text-2xl">Adjust {label.toLowerCase()}</p>
          <p className="text-xs text-cream/70">Drag the box over clean fabric only: no background, hands or deep folds.</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="h-10 w-10 shrink-0 rounded-full border border-cream/30 text-lg transition hover:bg-cream/10">
          ×
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-auto px-4 pb-4 lg:flex-row">
        <div ref={stage} className="relative inline-block touch-none overflow-hidden select-none" onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`Uploaded ${label.toLowerCase()} photo`}
            draggable={false}
            onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className="block max-h-[62vh] max-w-full"
          />
          <div
            data-handle="move"
            onPointerDown={begin}
            className="absolute cursor-move border-2 border-haldi shadow-[0_0_0_9999px_rgba(10,6,4,0.6)]"
            style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
          >
            <span data-handle="nw" onPointerDown={begin} className={`${corner} -top-2.5 -left-2.5 cursor-nwse-resize`} />
            <span data-handle="ne" onPointerDown={begin} className={`${corner} -top-2.5 -right-2.5 cursor-nesw-resize`} />
            <span data-handle="sw" onPointerDown={begin} className={`${corner} -bottom-2.5 -left-2.5 cursor-nesw-resize`} />
            <span data-handle="se" onPointerDown={begin} className={`${corner} -right-2.5 -bottom-2.5 cursor-nwse-resize`} />
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <p className="text-[0.65rem] tracking-[0.2em] text-cream/70 uppercase">Result</p>
          <div className="overflow-hidden rounded-sm border border-cream/20">{preview}</div>
          <div className="flex gap-2">
            <button onClick={() => turn(-90)} className="rounded-full border border-cream/30 px-4 py-2 text-sm transition hover:bg-cream/10">
              ⟲ Turn left
            </button>
            <button onClick={() => turn(90)} className="rounded-full border border-cream/30 px-4 py-2 text-sm transition hover:bg-cream/10">
              Turn right ⟳
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-cream/15 px-4 py-3 sm:px-6">
        <button onClick={() => setCrop(WHOLE_PHOTO)} className="mr-auto text-sm text-cream/70 underline underline-offset-4 hover:text-cream">
          Use whole photo
        </button>
        <button onClick={onClose} className="rounded-full border border-cream/30 px-6 py-2.5 text-sm transition hover:bg-cream/10">
          Cancel
        </button>
        <button onClick={() => onSave(crop)} className="rounded-full bg-haldi px-7 py-2.5 text-sm font-semibold text-[#3a0d18] transition hover:bg-[#f0bd47]">
          Save
        </button>
      </div>
    </div>
  );
}
