import { useEffect, useMemo, useRef, useState } from "react";
import { useDebounced } from "@/hooks/useDebounced";
import { errorMessage } from "@/lib/errors";
import { loadSetting, saveSetting } from "@/lib/storage";
import { ApiError } from "@/services/http";
import { downloadAllUrl, renderLook } from "@/services/renders";
import type { Pose } from "@/types/pose";
import type { Engine, LookSettings, RenderResult } from "@/types/render";
import type { Saree } from "@/types/saree";
import { DEFAULT_LOOK, FULL_SAREE, LOOK_DEBOUNCE_MS, PARALLEL_RENDERS } from "../constants";

export interface LookbookItem {
  id: string;
  name: string;
  /** The laid-out full saree, which is wide rather than portrait. */
  wide?: boolean;
}

interface Options {
  saree: Saree | null;
  /** The user pressed "Drape on model" (draping starts only then). */
  isDraped: boolean;
  poses: Pose[];
  /** A Gemini key is set up on the server. */
  aiReady: boolean;
}

const without = (set: Set<string>, id: string) => {
  const next = new Set(set);
  next.delete(id);
  return next;
};

/**
 * Every look of the saree: each pose plus the full saree. Draws them whenever the fabrics, the look
 * settings or the engine change, a few at a time. Finished looks are kept, so undoing a change is instant.
 */
export function useLookbook({ saree, isDraped, poses, aiReady }: Options) {
  const [look, setLook] = useState<LookSettings>(DEFAULT_LOOK);
  const debouncedLook = useDebounced(look, LOOK_DEBOUNCE_MS);
  const [renders, setRenders] = useState<Record<string, RenderResult>>({});
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const generation = useRef(0); // results from an older round of drawing are ignored
  const cache = useRef(new Map<string, RenderResult>());

  // AI drape is used whenever a key is set up, unless the user chose Standard or Gemini refused.
  const [preferred, setPreferred] = useState<Engine | null>(() => loadSetting("engine") as Engine | null);
  const [aiFailed, setAiFailed] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const engine: Engine = aiReady && preferred !== "local" && !aiFailed ? "ai" : "local";

  const changeEngine = (e: Engine) => {
    setPreferred(e);
    saveSetting("engine", e);
    setAiFailed(false);
    setAiNotice(null);
  };

  const looks: LookbookItem[] = useMemo(
    () => [...poses.map((p) => ({ id: p.id, name: p.name })), { id: FULL_SAREE, name: "Full saree", wide: true }],
    [poses],
  );

  const sareeKey = saree && isDraped ? `${saree.id}:${Object.values(saree.swatches).join("|")}` : null;

  useEffect(() => {
    const gen = ++generation.current;
    setErrors({});
    if (!saree || !sareeKey || poses.length === 0) {
      setRenders({});
      setPending(new Set());
      return;
    }
    // The AI drape ignores motif size and fold depth, so moving them doesn't draw again.
    const lookKey = engine === "ai" ? { ...debouncedLook, pattern: 1, folds: 1 } : debouncedLook;
    const base = `${sareeKey}|${JSON.stringify(lookKey)}|${engine}`;
    const cached: Record<string, RenderResult> = {};
    const queue: string[] = [];
    for (const l of looks) {
      const hit = cache.current.get(`${base}|${l.id}`);
      if (hit) cached[l.id] = hit;
      else queue.push(l.id);
    }
    // Keep the previous images on screen while new ones are drawn.
    setRenders((r) => ({ ...r, ...cached }));
    setPending(new Set(queue));

    const worker = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          const result = await renderLook(saree.id, id, lookKey, id === FULL_SAREE ? "local" : engine);
          cache.current.set(`${base}|${id}`, result);
          if (gen !== generation.current) return;
          setRenders((r) => ({ ...r, [id]: result }));
        } catch (err) {
          if (gen !== generation.current) return;
          if (engine === "ai" && err instanceof ApiError && (err.status === 402 || err.status === 503)) {
            // No usable Gemini key (e.g. the free tier): fall back to the built-in drape for everything.
            setAiNotice(err.message);
            setAiFailed(true);
            return;
          }
          setErrors((e) => ({ ...e, [id]: errorMessage(err, "Render failed") }));
        }
        setPending((p) => without(p, id));
      }
    };
    Array.from({ length: PARALLEL_RENDERS }, worker);
    // sareeKey stands for the saree and its fabric versions; the object itself changes on every update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sareeKey, looks, debouncedLook, engine]);

  /** AI drape: make one look again (each generation differs; the saved one is replaced). */
  const redo = async (id: string) => {
    if (!saree) return;
    const gen = generation.current;
    setPending((p) => new Set(p).add(id));
    try {
      const result = await renderLook(saree.id, id, debouncedLook, "ai", true);
      if (gen === generation.current) setRenders((r) => ({ ...r, [id]: result }));
    } catch (err) {
      if (gen === generation.current) setErrors((e) => ({ ...e, [id]: errorMessage(err, "Render failed") }));
    }
    // Other saved settings of this look still show the old drape.
    for (const k of cache.current.keys()) if (k.endsWith(`|ai|${id}`)) cache.current.delete(k);
    setPending((p) => without(p, id));
  };

  const ready = looks.filter((l) => renders[l.id]);
  const allDone = isDraped && pending.size === 0 && ready.length > 0;

  return {
    looks,
    renders,
    pending,
    errors,
    look,
    setLook,
    engine,
    changeEngine,
    aiNotice,
    redo,
    readyCount: ready.length,
    downloadAllHref: allDone && saree ? downloadAllUrl(saree.id, ready.map((l) => renders[l.id].file)) : undefined,
  };
}
