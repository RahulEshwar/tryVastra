"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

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

/** Fullscreen viewer: click to zoom and move to pan; arrows or swipe to browse; Esc to close. */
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

  useEffect(() => {
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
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
    <div role="dialog" aria-modal="true" aria-label={`${item.name}, large view`} className="fade-in fixed inset-0 z-50 flex flex-col bg-night/95 text-cream">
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
            <button onClick={() => onDownload(item)} className="rounded-full bg-haldi px-4 py-2 text-sm font-semibold text-[#3a0d18] transition hover:bg-[#f0bd47] sm:px-5">
              Download
            </button>
          )}
          <button ref={closeRef} onClick={onClose} aria-label="Close large view" className="flex h-10 w-10 items-center justify-center rounded-full border border-cream/30 text-xl transition hover:border-cream">
            ×
          </button>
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
          className={`fade-in max-h-full max-w-full select-none object-contain transition-transform duration-300 ${zoom ? "scale-[2.2] cursor-zoom-out" : "cursor-zoom-in"}`}
          draggable={false}
        />
        {items.length > 1 && (
          <>
            <button onClick={() => go(-1)} aria-label="Previous" className="absolute top-1/2 left-2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-cream/10 text-xl backdrop-blur transition hover:bg-cream/20 sm:flex">
              ←
            </button>
            <button onClick={() => go(1)} aria-label="Next" className="absolute top-1/2 right-2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-cream/10 text-xl backdrop-blur transition hover:bg-cream/20 sm:flex">
              →
            </button>
          </>
        )}
      </div>
      <p className="pb-4 text-center text-xs text-cream/50">{zoom ? "Move to look around · click to zoom out" : "Click the image to zoom · swipe or use arrow keys"}</p>
    </div>
  );
}
