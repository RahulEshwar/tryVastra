import SegmentedControl, { type Segment } from "@/components/ui/SegmentedControl";
import type { Engine } from "@/types/render";

const OPTIONS: Segment<Engine>[] = [
  { value: "ai", label: "AI drape", hint: "Photo-real drape by Gemini, about 20 seconds a look" },
  { value: "local", label: "Standard", hint: "Instant built-in drape, free" },
];

/** AI drape or the built-in drape. Shown only when a Gemini key is set up. */
export default function EngineSwitch({ engine, onChange }: { engine: Engine; onChange: (e: Engine) => void }) {
  return <SegmentedControl label="Drape engine" options={OPTIONS} value={engine} onChange={onChange} />;
}
