"use client";

import { useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Overlay, { CloseButton } from "@/components/ui/Overlay";
import type { Crop } from "@/types/saree";
import { WHOLE_PHOTO } from "../constants";

interface Props {
  label: string;
  src: string;
  initial: Crop;
  onSave: (crop: Crop) => void;
  onClose: () => void;
}

type Handle = "move" | "nw" | "ne" | "sw" | "se";

const MIN = 0.05; // smallest box, as a fraction of the photo
const PREVIEW = 150; // px
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const CORNER = "absolute h-5 w-5 rounded-full border-2 border-kumkum bg-cream shadow touch-none";

/** The box after dragging `handle` by (dx, dy), as fractions of the photo. */
function dragBox(s: Crop, handle: Handle, dx: number, dy: number): Crop {
  let { x, y, w, h } = s;
  if (handle === "move") {
    x = clamp(s.x + dx, 0, 1 - s.w);
    y = clamp(s.y + dy, 0, 1 - s.h);
    return { ...s, x, y };
  }
  if (handle.includes("w")) {
    x = clamp(s.x + dx, 0, s.x + s.w - MIN);
    w = s.x + s.w - x;
  } else {
    w = clamp(s.w + dx, MIN, 1 - s.x);
  }
  if (handle.includes("n")) {
    y = clamp(s.y + dy, 0, s.y + s.h - MIN);
    h = s.y + s.h - y;
  } else {
    h = clamp(s.h + dy, MIN, 1 - s.y);
  }
  return { ...s, x, y, w, h };
}

/** Choose which area of the uploaded photo to use, and turn it, when the automatic cut is wrong. */
export default function CropEditor({ label, src, initial, onSave, onClose }: Props) {
  const [crop, setCrop] = useState<Crop>(initial);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; x: number; y: number; start: Crop } | null>(null);
  const name = label.toLowerCase();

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
    if (d && box) setCrop(dragBox(d.start, d.handle, (e.clientX - d.x) / box.width, (e.clientY - d.y) / box.height));
  };

  const end = () => {
    drag.current = null;
  };

  const turn = (d: number) => setCrop((c) => ({ ...c, rotate: ((((c.rotate + d) % 360) + 360) % 360) as Crop["rotate"] }));

  return (
    <Overlay label={`Adjust ${name} photo`} onClose={onClose}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div>
          <p className="font-display text-2xl">Adjust {name}</p>
          <p className="text-xs text-cream/70">Drag the box over clean fabric only: no background, hands or deep folds.</p>
        </div>
        <CloseButton onClose={onClose} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-auto px-4 pb-4 lg:flex-row">
        <div ref={stage} className="relative inline-block touch-none overflow-hidden select-none" onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`Uploaded ${name} photo`}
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
            <span data-handle="nw" onPointerDown={begin} className={`${CORNER} -top-2.5 -left-2.5 cursor-nwse-resize`} />
            <span data-handle="ne" onPointerDown={begin} className={`${CORNER} -top-2.5 -right-2.5 cursor-nesw-resize`} />
            <span data-handle="sw" onPointerDown={begin} className={`${CORNER} -bottom-2.5 -left-2.5 cursor-nesw-resize`} />
            <span data-handle="se" onPointerDown={begin} className={`${CORNER} -right-2.5 -bottom-2.5 cursor-nwse-resize`} />
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <p className="text-[0.65rem] tracking-[0.2em] text-cream/70 uppercase">Result</p>
          <div className="overflow-hidden rounded-sm border border-cream/20">{natural && <CropPreview src={src} crop={crop} natural={natural} />}</div>
          <div className="flex gap-2">
            <Button variant="ghostDark" size="sm" onClick={() => turn(-90)}>
              ⟲ Turn left
            </Button>
            <Button variant="ghostDark" size="sm" onClick={() => turn(90)}>
              Turn right ⟳
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-cream/15 px-4 py-3 sm:px-6">
        <button type="button" onClick={() => setCrop(WHOLE_PHOTO)} className="mr-auto text-sm text-cream/70 underline underline-offset-4 hover:text-cream">
          Use whole photo
        </button>
        <Button variant="ghostDark" size="sm" className="px-6" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="gold" size="sm" className="px-7" onClick={() => onSave(crop)}>
          Save
        </Button>
      </div>
    </Overlay>
  );
}

/** The chosen area, turned, fitted into a small square. */
function CropPreview({ src, crop, natural }: { src: string; crop: Crop; natural: { w: number; h: number } }) {
  const pw = crop.w * natural.w;
  const ph = crop.h * natural.h;
  const sideways = crop.rotate % 180 !== 0;
  const k = PREVIEW / Math.max(sideways ? ph : pw, sideways ? pw : ph);
  return (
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
