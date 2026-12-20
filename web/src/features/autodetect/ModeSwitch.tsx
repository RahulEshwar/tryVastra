import SegmentedControl, { type Segment } from "@/components/ui/SegmentedControl";
import type { SareeMode } from "@/types/saree";

const OPTIONS: Segment<SareeMode>[] = [
  { value: "manual", label: "Upload each part", hint: "Body, border, pallu and blouse photos" },
  {
    value: "auto",
    label: "Auto-detect",
    hint: "One photo of the whole saree",
    icon: (active) => (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className={active ? "text-haldi" : "text-kumkum"}>
        <path d="M7 0l1.6 5.4L14 7l-5.4 1.6L7 14l-1.6-5.4L0 7l5.4-1.6z" fill="currentColor" />
      </svg>
    ),
  },
];

/** Part-by-part upload, or one photo of the whole saree. Hidden while AUTO_DETECT is off. */
export default function ModeSwitch({ mode, onChange, disabled }: { mode: SareeMode; onChange: (m: SareeMode) => void; disabled?: boolean }) {
  return <SegmentedControl label="How to add your saree" options={OPTIONS} value={mode} onChange={onChange} disabled={disabled} />;
}
