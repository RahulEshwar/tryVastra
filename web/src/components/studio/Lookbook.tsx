"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { fileUrl, type RenderResult } from "@/lib/api";
import Lightbox, { type LightboxItem } from "./Lightbox";

export interface Look {
  id: string;
  name: string;
  wide?: boolean; // the laid-out full saree
}

interface Props {
  looks: Look[];
  renders: Record<string, RenderResult>;
  pending: Set<string>;
  errors: Record<string, string>;
  downloadAllHref?: string;
  controls: ReactNode;
  /** AI drape only: generate this look again. */
  onRedo?: (id: string) => void;
}

async function downloadOne(url: string, name: string) {
  // Cross-origin <a download> is ignored by browsers, so fetch the bytes first.
  const blob = await (await fetch(url)).blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `tryvastra-${name.toLowerCase().replace(/\s+/g, "-")}.jpg`;
  a.click();
  URL.revokeObjectURL(href);
}

const pad = (n: number) => String(n).padStart(2, "0");

export default function Lookbook({ looks, renders, pending, errors, downloadAllHref, controls, onRedo }: Props) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const safeIndex = Math.min(index, looks.length - 1);
  const look = looks[safeIndex];
  const current = look ? renders[look.id] : undefined;

  const step = useCallback((d: number) => setIndex((i) => (i + d + looks.length) % looks.length), [looks.length]);

  useEffect(() => {
    if (viewer !== null) return; // the lightbox handles keys while open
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

  // One card. Desktop, portrait looks: the photo (sized to the screen height) on the left, and
  // everything else beside it, so the whole lookbook fits in one view. The full saree is wide,
  // so it spans the card and the same panel sits below it.
  return (
    <figure className="rounded-md bg-paper p-3 shadow-[0_40px_80px_-40px_rgba(60,40,20,0.35)] sm:p-5">
      <div className={`flex flex-col gap-6 ${wide ? "" : "lg:flex-row lg:gap-8"}`}>
        <div className={`relative rounded-sm border-2 border-haldi/60 p-2 sm:p-3 ${wide ? "" : "lg:shrink-0 lg:self-start"}`}>
          <button
            type="button"
            onClick={openViewer}
            disabled={!current}
            aria-label={`Open ${look.name} in large view`}
            className={`group relative mx-auto block max-w-full overflow-hidden bg-ivory ${
              wide ? "aspect-[3/1] w-full" : "aspect-[3/4] max-h-[78vh] w-full lg:h-[calc(100svh-19.5rem)] lg:max-h-none lg:min-h-[24rem] lg:w-auto"
            } ${current ? "cursor-zoom-in" : ""}`}
          >
            {current ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={current.url}
                src={fileUrl(current.url)}
                alt={`The saree, ${look.name}`}
                className={`fade-in h-full w-full object-contain transition duration-500 ${busy ? "opacity-60" : "opacity-100"}`}
              />
            ) : errors[look.id] ? (
              <span className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">{errors[look.id]}</span>
            ) : (
              <span className="shimmer flex h-full w-full items-end justify-center pb-10 text-xs tracking-[0.2em] text-kumkum uppercase">Draping</span>
            )}
            {current && (
              <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-night/70 px-3 py-1.5 text-[0.65rem] tracking-[0.14em] text-cream uppercase opacity-90 backdrop-blur-sm transition group-hover:bg-kumkum">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                </svg>
                View large
              </span>
            )}
            {current && busy && (
              <span className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-paper/90 px-3 py-1 text-[0.65rem] tracking-[0.16em] text-kumkum uppercase">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-kumkum" aria-hidden />
                Updating
              </span>
            )}
          </button>
          <div className="zari-band-thin mt-2 sm:mt-3" aria-hidden />
        </div>

        {/* Desktop, portrait looks: exactly as tall as the photo frame; the thumbnails take what's left. */}
        <div className={`flex min-w-0 flex-1 flex-col gap-5 ${wide ? "" : "lg:h-[calc(100svh-15.5rem)] lg:min-h-[28rem]"}`}>
          {/* This look */}
          <figcaption className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
            <div>
              <span className="eyebrow">
                Look {pad(safeIndex + 1)} / {pad(looks.length)}
              </span>
              <p className="mt-0.5 font-display text-3xl italic lg:text-4xl">{look.name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onRedo && !wide && (
                <button
                  onClick={() => onRedo(look.id)}
                  disabled={busy}
                  title="Generate this look again"
                  className="rounded-full border border-line px-4 py-3 text-sm text-ink transition hover:border-kumkum disabled:opacity-40"
                >
                  Try again
                </button>
              )}
              <button onClick={() => step(-1)} aria-label="Previous look" className="h-11 w-11 rounded-full border border-line text-ink transition hover:border-kumkum">
                ←
              </button>
              <button onClick={() => step(1)} aria-label="Next look" className="h-11 w-11 rounded-full border border-line text-ink transition hover:border-kumkum">
                →
              </button>
              <button
                onClick={() => current && downloadOne(fileUrl(current.url), look.name)}
                disabled={!current}
                className="ml-1 rounded-full bg-kumkum px-5 py-3 text-sm font-medium text-cream transition hover:bg-kumkum-deep disabled:opacity-40"
              >
                Download
              </button>
            </div>
          </figcaption>

          {/* Every look */}
          <div className="flex min-h-0 flex-1 flex-col">
            <p className="eyebrow mb-2">All looks</p>
            <ul className={`grid grid-cols-4 gap-2.5 p-1 ${wide ? "lg:grid-cols-8" : "lg:min-h-0 lg:flex-1 lg:grid-rows-2"}`}>
              {looks.map((l, i) => {
                const r = renders[l.id];
                const active = i === safeIndex;
                return (
                  <li key={l.id} className="min-h-0">
                    <button
                      onClick={() => setIndex(i)}
                      aria-label={l.name}
                      aria-current={active}
                      title={l.name}
                      className={`relative block aspect-[3/4] w-full overflow-hidden rounded-sm bg-ivory transition ${wide ? "" : "lg:aspect-auto lg:h-full"} ${
                        active ? "ring-2 ring-kumkum ring-offset-2 ring-offset-paper" : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      {r ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={fileUrl(r.url)} alt="" loading="lazy" decoding="async" className={`h-full w-full ${l.wide ? "object-cover" : "object-contain"}`} />
                      ) : (
                        <span className="shimmer block h-full w-full" />
                      )}
                      {l.wide && (
                        <span className="absolute inset-x-0 bottom-0 bg-night/70 py-0.5 text-center text-[0.55rem] tracking-[0.14em] text-cream uppercase">Full</span>
                      )}
                      {pending.has(l.id) && r && (
                        <span className="absolute inset-0 flex items-center justify-center bg-paper/40">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-cream border-t-kumkum" aria-hidden />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* The look of every image, and downloading them all */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
            <div className="min-w-0">{controls}</div>
            <a
              href={downloadAllHref}
              aria-disabled={!downloadAllHref}
              className={`shrink-0 rounded-full border px-6 py-3 text-center text-sm font-medium transition ${
                downloadAllHref ? "border-kumkum text-kumkum hover:bg-kumkum hover:text-cream" : "pointer-events-none border-line text-muted"
              }`}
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
          onDownload={(it) => downloadOne(it.url, it.name)}
        />
      )}
    </figure>
  );
}
