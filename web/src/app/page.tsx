"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SiteHeader, { Wordmark } from "@/components/SiteHeader";
import Dropzone from "@/components/studio/Dropzone";
import EngineSwitch from "@/components/studio/EngineSwitch";
import LookBar, { DEFAULT_LOOK } from "@/components/studio/LookBar";
import Lookbook, { type Look as LookItem } from "@/components/studio/Lookbook";
import ModeSwitch, { type Mode } from "@/components/studio/ModeSwitch";
import PartUploader from "@/components/studio/PartUploader";
import SareeParts from "@/components/studio/SareeParts";
import StudioIntro, { type StepState } from "@/components/studio/StudioIntro";
import { AUTO_DETECT } from "@/lib/features";
import {
  ApiError,
  createManualSaree,
  createSaree,
  cropPart,
  downloadAllUrl,
  getHealth,
  getSaree,
  listTemplates,
  REQUIRED_API_VERSION,
  renderPose,
  setBlouse,
  swapBodyPallu,
  uploadPart,
  type Crop,
  type Engine,
  type Look,
  type Part,
  type RenderResult,
  type Saree,
  type TemplateInfo,
} from "@/lib/api";

const PARALLEL = 3;
const FULL_SAREE = "full-saree";
// A real saree's four parts, bundled in public/sarees, so anyone can try the studio in one click.
const SAMPLE_PARTS: Part[] = ["body", "border", "pallu", "blouse"];
const key = (name: string) => `tryvastra.${name}`;

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// Browser storage only remembers where the user left off; everything works without it.
function load(name: string): string | null {
  try {
    return localStorage.getItem(key(name));
  } catch {
    return null;
  }
}
function save(name: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key(name), value);
    else localStorage.removeItem(key(name));
  } catch {
    // storage unavailable (private mode)
  }
}

export default function Studio() {
  const [poses, setPoses] = useState<TemplateInfo[]>([]);
  const [mode, setMode] = useState<Mode>("manual");
  const [sarees, setSarees] = useState<Partial<Record<Mode, Saree>>>({});
  const [draped, setDraped] = useState<Partial<Record<Mode, boolean>>>({});
  const [analysing, setAnalysing] = useState(false);
  const [uploading, setUploading] = useState<Part | null>(null);
  const [sampling, setSampling] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  const [renders, setRenders] = useState<Record<string, RenderResult>>({});
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const generation = useRef(0);
  const cache = useRef(new Map<string, RenderResult>());
  const lookbookRef = useRef<HTMLDivElement>(null);
  const [staleApi, setStaleApi] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [engine, setEngine] = useState<Engine>("local");
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const changeEngine = (e: Engine) => {
    setEngine(e);
    save("engine", e);
    setAiNotice(null);
  };
  const debouncedLook = useDebounced(look, 450);

  const saree = sarees[mode] ?? null;
  const setSaree = useCallback((m: Mode, s: Saree | null) => {
    setSarees((all) => ({ ...all, [m]: s ?? undefined }));
    save(`saree.${m}`, s?.id ?? null);
  }, []);

  useEffect(() => {
    getHealth()
      .then((h) => {
        setStaleApi(h.version < REQUIRED_API_VERSION);
        setAiReady(h.ai);
        // AI drape is the default whenever a key is set up, unless the user chose Standard.
        if (h.ai && load("engine") !== "local") setEngine("ai");
      })
      .catch(() => undefined);
    listTemplates()
      .then((all) => setPoses(all.filter((p) => p.prepared)))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load poses"));
    const savedMode = load("mode");
    if (AUTO_DETECT && (savedMode === "auto" || savedMode === "manual")) setMode(savedMode);
    for (const m of (AUTO_DETECT ? ["manual", "auto"] : ["manual"]) as Mode[]) {
      const id = load(`saree.${m}`);
      if (!id) continue;
      getSaree(id)
        .then((s) => {
          setSarees((all) => ({ ...all, [m]: s }));
          if (s.swatches.body) setDraped((d) => ({ ...d, [m]: true }));
        })
        .catch(() => save(`saree.${m}`, null));
    }
  }, []);

  const changeMode = (m: Mode) => {
    setMode(m);
    save("mode", m);
    setError(null);
  };

  // The model's poses, then the whole saree laid out flat.
  const looks: LookItem[] = useMemo(
    () => [...poses.map((p) => ({ id: p.id, name: p.name })), { id: FULL_SAREE, name: "Full saree", wide: true }],
    [poses],
  );

  // Render every look whenever the fabrics or the look settings change (once draped).
  // Finished renders are cached, so undoing a change is instant.
  const isDraped = Boolean(saree?.swatches.body && draped[mode]);
  const sareeKey = saree && isDraped ? `${saree.id}:${Object.values(saree.swatches).join("|")}` : null;
  useEffect(() => {
    const gen = ++generation.current;
    setErrors({});
    if (!saree || !sareeKey || poses.length === 0) {
      setRenders({});
      setPending(new Set());
      return;
    }
    // The AI drape ignores motif size and fold depth, so they don't make it render again.
    const lookKey = engine === "ai" ? { ...debouncedLook, pattern: 1, folds: 1 } : debouncedLook;
    const base = `${sareeKey}|${JSON.stringify(lookKey)}|${engine}`;
    const cached: Record<string, RenderResult> = {};
    const queue: string[] = [];
    for (const l of looks) {
      const hit = cache.current.get(`${base}|${l.id}`);
      if (hit) cached[l.id] = hit;
      else queue.push(l.id);
    }
    // Keep the previous images on screen while new ones render.
    setRenders((r) => ({ ...r, ...cached }));
    setPending(new Set(queue));

    const worker = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          const result = await renderPose(saree.id, id, lookKey, id === FULL_SAREE ? "local" : engine);
          cache.current.set(`${base}|${id}`, result);
          if (gen !== generation.current) return;
          setRenders((r) => ({ ...r, [id]: result }));
        } catch (err) {
          if (gen !== generation.current) return;
          if (engine === "ai" && err instanceof ApiError && (err.status === 402 || err.status === 503)) {
            // No usable Gemini key (e.g. free tier): fall back to the built-in drape for everything.
            setAiNotice(err.message);
            setEngine("local");
            return;
          }
          setErrors((e) => ({ ...e, [id]: err instanceof Error ? err.message : "Render failed" }));
        }
        setPending((p) => {
          const next = new Set(p);
          next.delete(id);
          return next;
        });
      }
    };
    Array.from({ length: PARALLEL }, worker);
    // sareeKey captures the saree and its fabric versions; the object itself changes identity on every update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sareeKey, looks, debouncedLook, engine]);

  // AI drape: make one look again (each generation differs; the cached one is replaced).
  const redo = async (id: string) => {
    if (!saree) return;
    const gen = generation.current;
    setPending((p) => new Set(p).add(id));
    try {
      const result = await renderPose(saree.id, id, debouncedLook, "ai", true);
      if (gen === generation.current) setRenders((r) => ({ ...r, [id]: result }));
    } catch (err) {
      if (gen === generation.current) setErrors((e) => ({ ...e, [id]: err instanceof Error ? err.message : "Render failed" }));
    }
    // Other cached settings of this look still point at the old drape.
    for (const k of cache.current.keys()) if (k.endsWith(`|ai|${id}`)) cache.current.delete(k);
    setPending((p) => {
      const next = new Set(p);
      next.delete(id);
      return next;
    });
  };

  const act = async (fn: () => Promise<Saree>) => {
    setError(null);
    setWorking(true);
    try {
      setSaree(mode, await fn());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setWorking(false);
    }
  };

  /** Upload one part into `target` (a new saree when null); returns the updated saree, or null on failure. */
  const uploadInto = async (target: Saree | null, part: Part, file: File): Promise<Saree | null> => {
    const m = mode;
    setError(null);
    setUploading(part);
    try {
      const s = await uploadPart((target ?? (await createManualSaree())).id, part, file);
      setSaree(m, s);
      return s;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      return null;
    } finally {
      setUploading(null);
    }
  };

  const onUploadPart = (part: Part, file: File) => void uploadInto(sarees[mode] ?? null, part, file);

  const onCropPart = async (part: Part, crop: Crop) => {
    if (!saree) return;
    setError(null);
    setUploading(part);
    try {
      setSaree(mode, await cropPart(saree.id, part, crop));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not adjust that photo");
    } finally {
      setUploading(null);
    }
  };

  const showLookbook = () => setTimeout(() => lookbookRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);

  const drape = () => {
    setDraped((d) => ({ ...d, [mode]: true }));
    showLookbook();
  };

  const trySample = async () => {
    setSampling(true);
    setDraped((d) => ({ ...d, manual: false }));
    let target: Saree | null = null;
    for (const part of SAMPLE_PARTS) {
      const blob = await fetch(`/sarees/${part}.jpg`).then((r) => r.blob());
      target = await uploadInto(target, part, new File([blob], `sample-${part}.jpg`, { type: "image/jpeg" }));
      if (!target) break;
    }
    setSampling(false);
    if (target) drape();
  };

  const onAutoPhoto = async (file: File) => {
    setError(null);
    setAnalysing(true);
    try {
      setSaree("auto", await createSaree(file));
      setDraped((d) => ({ ...d, auto: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setAnalysing(false);
    }
  };

  const startOver = () => {
    setSaree(mode, null);
    setDraped((d) => ({ ...d, [mode]: false }));
  };

  const ready = looks.filter((l) => renders[l.id]);
  const allDone = isDraped && pending.size === 0 && ready.length > 0;
  const filled = saree ? Object.keys(saree.swatches).length : 0;
  const hasBody = Boolean(saree?.swatches.body);
  const steps: [StepState, StepState, StepState] = [
    hasBody ? "done" : "current",
    isDraped ? "done" : hasBody ? "current" : "todo",
    allDone ? "done" : isDraped ? "current" : "todo",
  ];
  const busy = uploading !== null || sampling;

  return (
    <>
      <SiteHeader />
      <StudioIntro steps={steps} poseCount={poses.length} ai={aiReady} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-16 sm:px-5 sm:pt-8">
        {staleApi && (
          <div role="alert" className="mb-6 rounded-md border border-haldi bg-haldi/15 px-4 py-3 text-sm">
            The tryVastra server is running an older version, so some looks won&apos;t work. Stop it with <strong>Ctrl+C</strong> and run{" "}
            <code className="rounded bg-paper px-1.5 py-0.5">npm run dev</code> again.
          </div>
        )}

        {error && (
          <div role="alert" className="mb-6 rounded-sm border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <section aria-labelledby="parts-title">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Step 1</p>
              <h2 id="parts-title" className="mt-2 font-display text-3xl font-medium sm:text-4xl">
                Your saree&apos;s photos
              </h2>
              <p className="mt-1 max-w-lg text-sm text-muted">
                {mode === "manual"
                  ? "Add a photo of each part, laid flat in good light. Phone photos are fine."
                  : "Drop one photo of the whole saree and we find the body, pallu, border and blouse for you."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {AUTO_DETECT && <ModeSwitch mode={mode} onChange={changeMode} disabled={analysing || busy} />}
              {mode === "manual" && !saree && (
                <button
                  onClick={trySample}
                  disabled={busy}
                  className="flex items-center gap-2 rounded-full border border-kumkum px-5 py-2.5 text-sm font-medium text-kumkum transition hover:bg-kumkum hover:text-cream disabled:opacity-60"
                >
                  {sampling && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
                  {sampling ? "Loading the sample…" : "Try a sample saree"}
                </button>
              )}
            </div>
          </div>

          {mode === "manual" ? (
            <>
              <PartUploader saree={saree} uploading={uploading} onUpload={onUploadPart} onCrop={onCropPart} />
              <div className="mt-6 flex flex-col-reverse items-stretch gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  {filled === 0
                    ? "Start with the body: a flat, evenly lit close-up works best."
                    : `${filled} of 4 parts added${hasBody ? "" : " (the body is still needed)"}. Missing parts are filled in from the body.`}
                  {saree && !busy && (
                    <button onClick={startOver} className="ml-3 underline underline-offset-4 hover:text-ink">
                      Start over
                    </button>
                  )}
                </p>
                {isDraped ? (
                  <button onClick={showLookbook} className="rounded-full border border-kumkum px-7 py-3 text-sm font-medium text-kumkum transition hover:bg-kumkum hover:text-cream">
                    See the looks ↓
                  </button>
                ) : (
                  <button
                    onClick={drape}
                    disabled={!hasBody || busy}
                    className="rounded-full bg-kumkum px-8 py-3.5 text-sm font-medium tracking-wide text-cream shadow-md shadow-kumkum/20 transition hover:-translate-y-0.5 hover:bg-kumkum-deep disabled:cursor-not-allowed disabled:bg-line disabled:text-muted disabled:shadow-none disabled:hover:translate-y-0"
                  >
                    Drape on model
                  </button>
                )}
              </div>
            </>
          ) : saree && !analysing ? (
            <SareeParts
              saree={saree}
              busy={working || busy}
              uploading={uploading}
              onSwap={() => act(() => swapBodyPallu(saree.id))}
              onBlouse={(source) => act(() => setBlouse(saree.id, source))}
              onReplace={onUploadPart}
              onNew={startOver}
            />
          ) : (
            <Dropzone busy={analysing} onFile={onAutoPhoto} />
          )}
        </section>

        <section aria-labelledby="looks-title" className="mt-14">
          <div className="zari-band-thin -mx-4 mb-10 sm:mx-0 sm:rounded-sm" aria-hidden />
          {/* Scroll target: the heading sits just under the sticky header, with the stage below it in view. */}
          <div ref={lookbookRef} className="mb-6 flex scroll-mt-20 flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{isDraped ? "Step 2 & 3" : "Step 2"}</p>
              <h2 id="looks-title" className="mt-2 font-display text-3xl font-medium sm:text-4xl">
                The lookbook
              </h2>
              <p className="mt-1 text-sm text-muted" aria-live="polite">
                {!isDraped
                  ? "Your saree on the model in every pose, and laid out end to end."
                  : pending.size > 0
                    ? `${engine === "ai" ? "Draping with AI, about 20 seconds a look" : "Draping"}… ${looks.length - pending.size} of ${looks.length} looks ready`
                    : `${ready.length} looks ready. Click any look to view it large and zoom in.`}
              </p>
            </div>
            {isDraped && aiReady && <EngineSwitch engine={engine} onChange={changeEngine} />}
          </div>

          {aiNotice && isDraped && (
            <div role="status" className="mb-6 rounded-md border border-haldi bg-haldi/15 px-4 py-3 text-sm">
              {aiNotice} Showing the standard drape for now.
            </div>
          )}

          {isDraped && saree ? (
            <Lookbook
              looks={looks}
              renders={renders}
              pending={pending}
              errors={errors}
              downloadAllHref={allDone ? downloadAllUrl(saree.id, ready.map((p) => renders[p.id].file)) : undefined}
              controls={<LookBar look={look} onChange={setLook} ai={engine === "ai"} />}
              onRedo={engine === "ai" ? redo : undefined}
            />
          ) : (
            // Until the saree is draped: a glimpse of the result, so it is clear what the studio makes.
            <figure className="overflow-hidden rounded-md border border-dashed border-haldi/70 bg-paper">
              <div className="grid gap-0 md:grid-cols-[1fr_16rem]">
                <div className="relative aspect-[2400/506] min-h-28 w-full">
                  <Image src="/sarees/full-saree.jpg" alt="Example: a whole saree laid out flat, with blouse piece, body, borders and pallu" fill sizes="(min-width: 768px) 50rem, 100vw" className="object-cover object-left opacity-90" />
                </div>
                <figcaption className="flex flex-col justify-center gap-2 border-t border-line p-5 md:border-t-0 md:border-l">
                  <span className="eyebrow">Example</span>
                  <span className="font-display text-xl leading-snug">The full saree, made from four photos</span>
                  <span className="text-xs text-muted">Your looks appear here after you press Drape on model.</span>
                </figcaption>
              </div>
            </figure>
          )}
        </section>
      </main>

      <footer className="bg-night text-cream/70">
        <div className="zari-band-thin opacity-80" aria-hidden />
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs sm:flex-row sm:px-5">
          <Wordmark className="text-xl! text-cream" />
          <span>Fabric to model, in minutes.</span>
        </div>
      </footer>
    </>
  );
}
