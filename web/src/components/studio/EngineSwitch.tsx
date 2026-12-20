import type { Engine } from "@/lib/api";

const OPTIONS: { value: Engine; label: string; hint: string }[] = [
  { value: "ai", label: "AI drape", hint: "Photo-real drape by Gemini, about 20 seconds a look" },
  { value: "local", label: "Standard", hint: "Instant built-in drape, free" },
];

export default function EngineSwitch({ engine, onChange }: { engine: Engine; onChange: (e: Engine) => void }) {
  return (
    <div role="radiogroup" aria-label="Drape engine" className="inline-flex rounded-full border border-line bg-paper p-1">
      {OPTIONS.map((o) => {
        const active = engine === o.value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${active ? "bg-kumkum text-cream shadow" : "text-muted hover:text-ink"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
