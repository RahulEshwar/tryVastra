import { useCallback, useEffect, useState } from "react";
import { AUTO_DETECT } from "@/config/features";
import { errorMessage } from "@/lib/errors";
import { loadSetting, saveSetting } from "@/lib/storage";
import { getSamplePhoto, SAMPLE_PARTS } from "@/services/samples";
import { createSaree, createSareeFromPhoto, cropPart, getSaree, setBlouseSource, swapBodyPallu, uploadPart } from "@/services/sarees";
import type { BlouseSource, Crop, Part, Saree, SareeMode } from "@/types/saree";

const MODES: SareeMode[] = AUTO_DETECT ? ["manual", "auto"] : ["manual"];

/**
 * The saree being worked on, and everything the user does to its photos.
 * Each mode keeps its own saree, and the browser remembers them across visits.
 */
export function useSaree() {
  // Auto mode is only ever restored while AUTO_DETECT is on (then the server's first render may differ).
  const [mode, setMode] = useState<SareeMode>(() => (AUTO_DETECT && loadSetting("mode") === "auto" ? "auto" : "manual"));
  const [sarees, setSarees] = useState<Partial<Record<SareeMode, Saree>>>({});
  const [draped, setDraped] = useState<Partial<Record<SareeMode, boolean>>>({});
  const [uploading, setUploading] = useState<Part | null>(null);
  const [sampling, setSampling] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saree = sarees[mode] ?? null;

  const store = useCallback((m: SareeMode, s: Saree | null) => {
    setSarees((all) => ({ ...all, [m]: s ?? undefined }));
    saveSetting(`saree.${m}`, s?.id ?? null);
  }, []);

  // Pick up the sarees the user left off with.
  useEffect(() => {
    for (const m of MODES) {
      const id = loadSetting(`saree.${m}`);
      if (!id) continue;
      getSaree(id)
        .then((s) => {
          setSarees((all) => ({ ...all, [m]: s }));
          if (s.swatches.body) setDraped((d) => ({ ...d, [m]: true }));
        })
        .catch(() => saveSetting(`saree.${m}`, null));
    }
  }, []);

  /** Run one request, showing `setBusy` meanwhile; on failure show the error and return null. */
  const run = async <T>(task: () => Promise<T>, fallback: string, setBusy: (busy: boolean) => void): Promise<T | null> => {
    setError(null);
    setBusy(true);
    try {
      return await task();
    } catch (err) {
      setError(errorMessage(err, fallback));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const busyWith = (part: Part) => (busy: boolean) => setUploading(busy ? part : null);

  /** Upload one part into `target` (a new saree when null); returns the updated saree, or null. */
  const uploadInto = (target: Saree | null, part: Part, getFile: () => File | Promise<File>, fallback: string) => {
    const m = mode;
    return run(
      async () => {
        const s = await uploadPart((target ?? (await createSaree())).id, part, await getFile());
        store(m, s);
        return s;
      },
      fallback,
      busyWith(part),
    );
  };

  const upload = (part: Part, file: File) => void uploadInto(saree, part, () => file, "Upload failed");

  const crop = (part: Part, area: Crop) => {
    if (!saree) return;
    void run(async () => store(mode, await cropPart(saree.id, part, area)), "Could not adjust that photo", busyWith(part));
  };

  /** Upload the sample saree's four photos, one after another. Returns whether it worked. */
  const loadSample = async (): Promise<boolean> => {
    setSampling(true);
    let target: Saree | null = null;
    for (const part of SAMPLE_PARTS) {
      target = await uploadInto(target, part, () => getSamplePhoto(part), "Could not load the sample saree");
      if (!target) break;
    }
    setSampling(false);
    return target !== null;
  };

  const drape = () => setDraped((d) => ({ ...d, [mode]: true }));

  const startOver = () => {
    store(mode, null);
    setDraped((d) => ({ ...d, [mode]: false }));
  };

  const changeMode = (m: SareeMode) => {
    setMode(m);
    saveSetting("mode", m);
    setError(null);
  };

  // --- Auto mode (hidden behind AUTO_DETECT) ---

  const uploadWholePhoto = (file: File) =>
    void run(
      async () => {
        store("auto", await createSareeFromPhoto(file));
        setDraped((d) => ({ ...d, auto: true }));
      },
      "Upload failed",
      setAnalysing,
    );

  const swap = () => saree && void run(async () => store(mode, await swapBodyPallu(saree.id)), "Something went wrong", setWorking);

  const blouseFrom = (source: Exclude<BlouseSource, "custom">) =>
    saree && void run(async () => store(mode, await setBlouseSource(saree.id, source)), "Something went wrong", setWorking);

  return {
    mode,
    changeMode,
    saree,
    hasBody: Boolean(saree?.swatches.body),
    isDraped: Boolean(saree?.swatches.body && draped[mode]),
    /** A photo is being uploaded or prepared. */
    busy: uploading !== null || sampling,
    uploading,
    sampling,
    analysing,
    working,
    error,
    upload,
    crop,
    loadSample,
    drape,
    startOver,
    uploadWholePhoto,
    swap,
    blouseFrom,
  };
}
