"use client";

import { useRef } from "react";
import SiteFooter from "@/components/layout/SiteFooter";
import SiteHeader from "@/components/layout/SiteHeader";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Spinner from "@/components/ui/Spinner";
import { AUTO_DETECT } from "@/config/features";
import Dropzone from "@/features/autodetect/Dropzone";
import ModeSwitch from "@/features/autodetect/ModeSwitch";
import SareeParts from "@/features/autodetect/SareeParts";
import EngineSwitch from "./components/EngineSwitch";
import LookBar from "./components/LookBar";
import Lookbook from "./components/Lookbook";
import LookbookPreview from "./components/LookbookPreview";
import PartUploader from "./components/PartUploader";
import StudioIntro, { type StepState } from "./components/StudioIntro";
import { useLookbook } from "./hooks/useLookbook";
import { useSaree } from "./hooks/useSaree";
import { useServerStatus } from "./hooks/useServerStatus";

/** The whole app on one page: what it does, step 1 (photos), then the lookbook (drape, view, download). */
export default function StudioPage() {
  const server = useServerStatus();
  const s = useSaree();
  const book = useLookbook({ saree: s.saree, isDraped: s.isDraped, poses: server.poses, aiReady: server.aiReady });
  const lookbookRef = useRef<HTMLDivElement>(null);

  const showLookbook = () => setTimeout(() => lookbookRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  const drape = () => {
    s.drape();
    showLookbook();
  };
  const trySample = async () => {
    if (await s.loadSample()) drape();
  };

  const allDone = s.isDraped && book.downloadAllHref !== undefined;
  const steps: [StepState, StepState, StepState] = [
    s.hasBody ? "done" : "current",
    s.isDraped ? "done" : s.hasBody ? "current" : "todo",
    allDone ? "done" : s.isDraped ? "current" : "todo",
  ];
  const filled = s.saree ? Object.keys(s.saree.swatches).length : 0;
  const error = s.error ?? server.error;

  return (
    <>
      <SiteHeader />
      <StudioIntro steps={steps} poseCount={server.poses.length} ai={server.aiReady} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-16 sm:px-5 sm:pt-8">
        {server.staleApi && (
          <Alert tone="warning" className="mb-6">
            The tryVastra server is running an older version, so some looks won&apos;t work. Stop it with <strong>Ctrl+C</strong> and run{" "}
            <code className="rounded bg-paper px-1.5 py-0.5">npm run dev</code> again.
          </Alert>
        )}
        {error && <Alert className="mb-6">{error}</Alert>}

        {/* Step 1: the saree's photos */}
        <section aria-labelledby="parts-title">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Step 1</p>
              <h2 id="parts-title" className="mt-2 font-display text-3xl font-medium sm:text-4xl">
                Your saree&apos;s photos
              </h2>
              <p className="mt-1 max-w-lg text-sm text-muted">
                {s.mode === "manual"
                  ? "Add a photo of each part, laid flat in good light. Phone photos are fine."
                  : "Drop one photo of the whole saree and we find the body, pallu, border and blouse for you."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {AUTO_DETECT && <ModeSwitch mode={s.mode} onChange={s.changeMode} disabled={s.analysing || s.busy} />}
              {s.mode === "manual" && !s.saree && (
                <Button variant="outline" className="py-2.5" onClick={trySample} disabled={s.busy}>
                  {s.sampling && <Spinner tone="current" className="h-3.5 w-3.5" />}
                  {s.sampling ? "Loading the sample…" : "Try a sample saree"}
                </Button>
              )}
            </div>
          </div>

          {s.mode === "manual" ? (
            <>
              <PartUploader saree={s.saree} uploading={s.uploading} onUpload={s.upload} onCrop={s.crop} />
              <div className="mt-6 flex flex-col-reverse items-stretch gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  {filled === 0
                    ? "Start with the body: a flat, evenly lit close-up works best."
                    : `${filled} of 4 parts added${s.hasBody ? "" : " (the body is still needed)"}. Missing parts are filled in from the body.`}
                  {s.saree && !s.busy && (
                    <button type="button" onClick={s.startOver} className="ml-3 underline underline-offset-4 hover:text-ink">
                      Start over
                    </button>
                  )}
                </p>
                {s.isDraped ? (
                  <Button variant="outline" className="justify-center px-7" onClick={showLookbook}>
                    See the looks ↓
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={drape}
                    disabled={!s.hasBody || s.busy}
                    className="justify-center shadow-md shadow-kumkum/20 hover:-translate-y-0.5 disabled:bg-line disabled:text-muted disabled:opacity-100 disabled:shadow-none disabled:hover:translate-y-0"
                  >
                    Drape on model
                  </Button>
                )}
              </div>
            </>
          ) : s.saree && !s.analysing ? (
            <SareeParts
              saree={s.saree}
              busy={s.working || s.busy}
              uploading={s.uploading}
              onSwap={s.swap}
              onBlouse={s.blouseFrom}
              onReplace={s.upload}
              onNew={s.startOver}
            />
          ) : (
            <Dropzone busy={s.analysing} onFile={s.uploadWholePhoto} />
          )}
        </section>

        {/* Steps 2 and 3: drape, view and download */}
        <section aria-labelledby="looks-title" className="mt-14">
          <div className="zari-band-thin -mx-4 mb-10 sm:mx-0 sm:rounded-sm" aria-hidden />
          {/* Scroll target: the heading sits just under the sticky header, with the stage below it in view. */}
          <div ref={lookbookRef} className="mb-6 flex scroll-mt-20 flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{s.isDraped ? "Step 2 & 3" : "Step 2"}</p>
              <h2 id="looks-title" className="mt-2 font-display text-3xl font-medium sm:text-4xl">
                The lookbook
              </h2>
              <p className="mt-1 text-sm text-muted" aria-live="polite">
                {!s.isDraped
                  ? "Your saree on the model in every pose, and laid out end to end."
                  : book.pending.size > 0
                    ? `${book.engine === "ai" ? "Draping with AI, about 20 seconds a look" : "Draping"}… ${book.looks.length - book.pending.size} of ${book.looks.length} looks ready`
                    : `${book.readyCount} looks ready. Click any look to view it large and zoom in.`}
              </p>
            </div>
            {s.isDraped && server.aiReady && <EngineSwitch engine={book.engine} onChange={book.changeEngine} />}
          </div>

          {book.aiNotice && s.isDraped && (
            <Alert tone="warning" className="mb-6">
              {book.aiNotice} Showing the standard drape for now.
            </Alert>
          )}

          {s.isDraped && s.saree ? (
            <Lookbook
              looks={book.looks}
              renders={book.renders}
              pending={book.pending}
              errors={book.errors}
              downloadAllHref={book.downloadAllHref}
              controls={<LookBar look={book.look} onChange={book.setLook} ai={book.engine === "ai"} />}
              onRedo={book.engine === "ai" ? book.redo : undefined}
            />
          ) : (
            <LookbookPreview />
          )}
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
