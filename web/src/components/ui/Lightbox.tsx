"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Button from "./Button";
import Overlay, { CloseButton } from "./Overlay";

export interface LightboxItem {
  id: string;
  name: string;
  url: string;
}

interface Props {
  items: LightboxItem[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onDownload?: (item: LightboxItem) => void;
  /** Extra buttons in the top bar, for the item on show. */
  actions?: (item: LightboxItem) => ReactNode;
}

const ZOOM = "scale-[2.2]";
const arrow =
  "absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-cream/10 text-xl backdrop-blur transition hover:bg-cream/20 sm:flex";

/** Full-screen image viewer: click to zoom and move to look around; arrows or swipe to browse; Esc closes. */
export default function Lightbox({ items, index, onIndex, onClose, onDownload, actions }: Props) {
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const touchX = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const item = items[index];

  const go = (d: number) => {
    setZoom(false);
    onIndex((index + d + items.length) % items.length);
  };

  useEffect(() => closeRef.current?.focus(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!item) return null;

  const setOriginFrom = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };

  return (
    <Overlay label={`${item.name}, large view`} onClose={onClose}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p className="min-w-0 truncate">
          <span className="font-display text-2xl italic">{item.name}</span>
          <span className="ml-3 text-xs tracking-[0.18em] text-cream/60 uppercase">
            {index + 1} / {items.length}
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {actions?.(item)}
          {onDownload && (
            <Button variant="gold" size="sm" onClick={() => onDownload(item)}>
              Download
            </Button>
          )}
          <CloseButton buttonRef={closeRef} onClose={onClose} label="Close large view" />
        </div>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 pb-4 sm:px-16"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null || zoom) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          touchX.current = null;
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={item.url}
          src={item.url}
          alt={item.name}
          onClick={(e) => {
            setOriginFrom(e);
            setZoom((z) => !z);
          }}
          onMouseMove={(e) => zoom && setOriginFrom(e)}
          style={{ transformOrigin: origin }}
          className={`fade-in max-h-full max-w-full select-none object-contain transition-transform duration-300 ${zoom ? `${ZOOM} cursor-zoom-out` : "cursor-zoom-in"}`}
          draggable={false}
        />
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous" className={`${arrow} left-2`}>
              ←
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next" className={`${arrow} right-2`}>
              →
            </button>
          </>
        )}
      </div>
      <p className="pb-4 text-center text-xs text-cream/50">{zoom ? "Move to look around · click to zoom out" : "Click the image to zoom · swipe or use arrow keys"}</p>
    </Overlay>
  );
}
