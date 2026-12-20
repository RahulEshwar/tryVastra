export type StepState = "done" | "current" | "todo";

const STEPS = [
  { title: "Add photos", text: "Body, border, pallu, blouse. Only the body is required." },
  { title: "Drape", text: "On the model in every pose, plus the full saree." },
  { title: "View & download", text: "Zoom into the weave. Download one, or all." },
];

interface Props {
  steps: [StepState, StepState, StepState];
  poseCount: number;
  ai: boolean;
}

/** What the studio does, in one slim band: a headline, what you get, and where you are in the process. */
export default function StudioIntro({ steps, poseCount, ai }: Props) {
  const features = [`${poseCount || 7} model poses`, "Full saree view", "Zoom to the thread", "Download one or all", ...(ai ? ["AI drape"] : [])];

  return (
    <section className="bg-[linear-gradient(135deg,#0b3a43_0%,#0e4a55_50%,#4a1020_100%)] text-cream">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-5 md:grid-cols-[1.35fr_1fr] md:items-center md:gap-10 md:py-7">
        <div>
          <p className="text-[0.65rem] font-semibold tracking-[0.3em] text-haldi uppercase">Virtual saree studio</p>
          <h1 className="mt-2 font-display text-[2.1rem] leading-[1.08] font-medium sm:text-[2.6rem]">
            Your saree, <span className="italic text-haldi">draped</span> on a model.
          </h1>
          <p className="mt-2 max-w-xl text-[0.92rem] leading-relaxed text-cream/80">
            Photograph each part of the saree. Get catalogue-ready images in minutes, with no photoshoot.
          </p>
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="What you get">
            {features.map((f) => (
              <li key={f} className="rounded-full border border-cream/25 bg-cream/5 px-2.5 py-0.5 text-[0.7rem] text-cream/90">
                {f}
              </li>
            ))}
          </ul>
        </div>

        <ol className="grid gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => {
            const state = steps[i];
            return (
              <li
                key={s.title}
                aria-current={state === "current" ? "step" : undefined}
                className={`flex items-center gap-3 rounded-md border px-3 py-2 transition ${
                  state === "current" ? "border-haldi bg-cream/10 shadow-lg shadow-black/20" : "border-cream/15 bg-cream/[0.03]"
                }`}
              >
                <span
                  // Sans numerals: the display font's old-style 1 reads like an "I".
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    state === "done" ? "bg-haldi text-[#3a0d18]" : state === "current" ? "bg-kumkum text-cream ring-2 ring-haldi" : "border border-cream/30 text-cream/70"
                  }`}
                >
                  {state === "done" ? (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-label="Done">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="min-w-0">
                  <span className={`block font-display text-lg leading-tight ${state === "todo" ? "text-cream/75" : ""}`}>{s.title}</span>
                  <span className="block truncate text-xs text-cream/70">{s.text}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="zari-band-thin" aria-hidden />
    </section>
  );
}
