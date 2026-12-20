"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Button, { buttonClass } from "@/components/ui/Button";
import Lightbox, { type LightboxItem } from "@/components/ui/Lightbox";
import { downloadImage } from "@/lib/download";
import { fileUrl } from "@/services/http";
import type { RenderResult } from "@/types/render";
import type { LookbookItem } from "../hooks/useLookbook";
import LookStage from "./LookStage";
import LookThumbnails from "./LookThumbnails";

interface Props {
  looks: LookbookItem[];
  renders: Record<string, RenderResult>;
  pending: Set<string>;
  errors: Record<string, string>;
  downloadAllHref?: string;
  /** The background and adjustment controls. */
  controls: ReactNode;
  /** AI drape only: generate this look again. */
  onRedo?: (id: string) => void;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * One card. Desktop, portrait looks: the photo on the left, sized to the screen height, and
 * everything else beside it, so the whole lookbook fits in one view. The full saree is wide,
 * so it spans the card and the same panel sits below it.
 */
export default function Lookbook({ looks, renders, pending, errors, downloadAllHref, controls, onRedo }: Props) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const safeIndex = Math.min(index, looks.length - 1);
  const look = looks[safeIndex];
  const current = look ? renders[look.id] : undefined;

  const step = useCallback((d: number) => setIndex((i) => (i + d + looks.length) % looks.length), [looks.length]);

  useEffect(() => {
    if (viewer !== null) return; // the large view handles keys while open
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea")) return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, viewer]);

  if (!look) return null;
  const busy = pending.has(look.id);
  const wide = Boolean(look.wide);
  const viewable: LightboxItem[] = looks.filter((l) => renders[l.id]).map((l) => ({ id: l.id, name: l.name, url: fileUrl(renders[l.id].url) }));
  const openViewer = () => {
    const i = viewable.findIndex((v) => v.id === look.id);
    if (i >= 0) setViewer(i);
  };

  return (
    <figure className="rounded-md bg-paper p-3 shadow-[0_40px_80px_-40px_rgba(60,40,20,0.35)] sm:p-5">
      <div className={`flex flex-col gap-6 ${wide ? "" : "lg:flex-row lg:gap-8"}`}>
        <LookStage look={look} render={current} error={errors[look.id]} busy={busy} onOpen={openViewer} />

        {/* Desktop, portrait looks: exactly as tall as the photo frame; the thumbnails take what's left. */}
        <div className={`flex min-w-0 flex-1 flex-col gap-5 ${wide ? "" : "lg:h-[calc(100svh-15.5rem)] lg:min-h-[28rem]"}`}>
          <figcaption className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
            <div>
              <span className="eyebrow">
                Look {pad(safeIndex + 1)} / {pad(looks.length)}
              </span>
              <p className="mt-0.5 font-display text-3xl italic lg:text-4xl">{look.name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onRedo && !wide && (
                <Button variant="ghost" onClick={() => onRedo(look.id)} disabled={busy} title="Generate this look again">
                  Try again
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => step(-1)} aria-label="Previous look">
                ←
              </Button>
              <Button variant="ghost" size="icon" onClick={() => step(1)} aria-label="Next look">
                →
              </Button>
              <Button className="ml-1" onClick={() => current && downloadImage(fileUrl(current.url), look.name)} disabled={!current}>
                Download
              </Button>
            </div>
          </figcaption>

          <LookThumbnails looks={looks} renders={renders} pending={pending} active={safeIndex} onSelect={setIndex} fill={!wide} />

          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
            <div className="min-w-0">{controls}</div>
            <a
              href={downloadAllHref}
              aria-disabled={!downloadAllHref}
              className={downloadAllHref ? buttonClass("outline", "md", "shrink-0 px-6") : buttonClass("ghost", "md", "pointer-events-none shrink-0 px-6 text-muted")}
            >
              {downloadAllHref ? `Download all ${looks.length} (ZIP)` : "Preparing downloads…"}
            </a>
          </div>
        </div>
      </div>

      {viewer !== null && (
        <Lightbox
          items={viewable}
          index={Math.min(viewer, viewable.length - 1)}
          onIndex={(i) => {
            setViewer(i);
            const li = looks.findIndex((l) => l.id === viewable[i].id);
            if (li >= 0) setIndex(li);
          }}
          onClose={() => setViewer(null)}
          onDownload={(it) => downloadImage(it.url, it.name)}
        />
      )}
    </figure>
  );
}
