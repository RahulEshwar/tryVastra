"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { REGION_COLOURS, type RegionName } from "@/lib/api";

type Tool = RegionName | "erase";
type View = { scale: number; ox: number; oy: number };

interface Props {
  photoUrl: string;
  regionsUrl: string | null;
  busy?: boolean;
  onSave: (mask: Blob) => void;
}

const CANVAS_H = 680;
const MAX_UNDO = 20;
const LABELS: Record<Tool, string> = {
  pallu: "Pallu",
  body: "Body / pleats",
  blouse: "Blouse",
  border: "Border",
  erase: "Erase (not saree)",
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export default function MaskEditor({ photoUrl, regionsUrl, busy, onSave }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoRef = useRef<HTMLImageElement | null>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const undoRef = useRef<ImageData[]>([]);
  const strokeRef = useRef<{ x: number; y: number } | null>(null);
  const panRef = useRef<{ x: number; y: number } | null>(null);

  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(800);
  const [view, setView] = useState<View>({ scale: 1, ox: 0, oy: 0 });
  const [tool, setTool] = useState<Tool>("pallu");
  const [brush, setBrush] = useState(24);
  const [opacity, setOpacity] = useState(0.55);
  const [sareeOnly, setSareeOnly] = useState(true);
  const [moveMode, setMoveMode] = useState(false);
  const [tick, setTick] = useState(0); // bumps after each paint to redraw
  const [undoCount, setUndoCount] = useState(0);

  const fit = useCallback((cw: number): View => {
    const img = photoRef.current;
    if (!img) return { scale: 1, ox: 0, oy: 0 };
    const scale = Math.min(cw / img.width, CANVAS_H / img.height) * 0.97;
    return { scale, ox: (cw - img.width * scale) / 2, oy: (CANVAS_H - img.height * scale) / 2 };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const photo = await loadImage(photoUrl);
      const mask = document.createElement("canvas");
      mask.width = photo.width;
      mask.height = photo.height;
      if (regionsUrl) mask.getContext("2d")!.drawImage(await loadImage(regionsUrl), 0, 0);
      if (cancelled) return;
      photoRef.current = photo;
      maskRef.current = mask;
      undoRef.current = [];
      setUndoCount(0);
      setView(fit(wrapRef.current?.clientWidth ?? 800));
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [photoUrl, regionsUrl, fit]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth);
      setView(fit(el.clientWidth));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setView((v) => {
        const scale = Math.min(12, Math.max(0.1, v.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
        const k = scale / v.scale;
        return { scale, ox: mx - (mx - v.ox) * k, oy: my - (my - v.oy) * k };
      });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const photo = photoRef.current;
    const mask = maskRef.current;
    if (!canvas || !photo || !mask || !ready) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = CANVAS_H * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, CANVAS_H);
    ctx.imageSmoothingEnabled = view.scale < 2;
    const w = photo.width * view.scale;
    const h = photo.height * view.scale;
    ctx.drawImage(photo, view.ox, view.oy, w, h);
    ctx.globalAlpha = opacity;
    ctx.drawImage(mask, view.ox, view.oy, w, h);
    ctx.globalAlpha = 1;
  }, [ready, width, view, opacity, tick]);

  const toImage = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - view.ox) / view.scale,
      y: (e.clientY - rect.top - view.oy) / view.scale,
    };
  };

  const paintTo = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = maskRef.current!.getContext("2d")!;
    ctx.save();
    if (tool === "erase") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "#000";
    } else {
      // source-atop only recolours pixels that are already saree, so nothing spills onto skin.
      ctx.globalCompositeOperation = sareeOnly ? "source-atop" : "source-over";
      ctx.strokeStyle = REGION_COLOURS[tool];
    }
    ctx.lineWidth = brush;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + 0.01, to.y);
    ctx.stroke();
    ctx.restore();
    setTick((t) => t + 1);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!ready) return;
    canvasRef.current!.setPointerCapture(e.pointerId);
    if (moveMode || e.button === 1 || e.button === 2) {
      panRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    const mask = maskRef.current!;
    const snap = mask.getContext("2d")!.getImageData(0, 0, mask.width, mask.height);
    undoRef.current = [...undoRef.current.slice(-(MAX_UNDO - 1)), snap];
    setUndoCount(undoRef.current.length);
    const p = toImage(e);
    strokeRef.current = p;
    paintTo(p, p);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (panRef.current) {
      const dx = e.clientX - panRef.current.x;
      const dy = e.clientY - panRef.current.y;
      panRef.current = { x: e.clientX, y: e.clientY };
      setView((v) => ({ ...v, ox: v.ox + dx, oy: v.oy + dy }));
      return;
    }
    if (!strokeRef.current) return;
    const p = toImage(e);
    paintTo(strokeRef.current, p);
    strokeRef.current = p;
  };

  const onPointerUp = () => {
    strokeRef.current = null;
    panRef.current = null;
  };

  const undo = () => {
    const snap = undoRef.current.pop();
    if (!snap) return;
    maskRef.current!.getContext("2d")!.putImageData(snap, 0, 0);
    setUndoCount(undoRef.current.length);
    setTick((t) => t + 1);
  };

  const save = () => maskRef.current?.toBlob((b) => b && onSave(b), "image/png");

  const btn =
    "rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(LABELS) as Tool[]).map((t) => (
          <button
            key={t}
            onClick={() => {
              setTool(t);
              setMoveMode(false);
            }}
            aria-pressed={tool === t && !moveMode}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium ${
              tool === t && !moveMode ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-700"
            }`}
          >
            <span
              className="inline-block h-3 w-3 rounded-sm border border-stone-400"
              style={{ background: t === "erase" ? "transparent" : REGION_COLOURS[t] }}
            />
            {LABELS[t]}
          </button>
        ))}
        <button className={btn} aria-pressed={moveMode} onClick={() => setMoveMode((m) => !m)}>
          {moveMode ? "Moving (click to paint)" : "Move"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm text-stone-700">
        <label className="flex items-center gap-2">
          Brush
          <input type="range" min={4} max={120} value={brush} onChange={(e) => setBrush(+e.target.value)} />
          <span className="w-8 tabular-nums">{brush}</span>
        </label>
        <label className="flex items-center gap-2">
          Overlay
          <input type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={sareeOnly} onChange={(e) => setSareeOnly(e.target.checked)} />
          Repaint saree only
        </label>
        <button className={btn} onClick={undo} disabled={undoCount === 0}>Undo</button>
        <button className={btn} onClick={() => setView(fit(width))}>Reset zoom</button>
      </div>

      <div ref={wrapRef} className="overflow-hidden rounded-xl border border-stone-300 bg-stone-200">
        <canvas
          ref={canvasRef}
          style={{ width, height: CANVAS_H, touchAction: "none", cursor: moveMode ? "grab" : "crosshair" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>

      <p className="text-sm text-stone-600">
        Paint each part of the saree in its colour. With &ldquo;Repaint saree only&rdquo; on, the brush only recolours
        areas already marked as saree; turn it off to add missed areas. Scroll to zoom; right-drag or Move to pan.
      </p>

      <button
        className="rounded-md bg-[#a81f3d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8c1933] disabled:opacity-50"
        disabled={busy || !ready}
        onClick={save}
      >
        {busy ? "Saving…" : "Save regions"}
      </button>
    </div>
  );
}
