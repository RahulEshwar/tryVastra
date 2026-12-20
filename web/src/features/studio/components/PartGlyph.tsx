import type { Part } from "@/types/saree";

/** Line drawing of a part, shown in its empty upload slot. */
export default function PartGlyph({ part }: { part: Part }) {
  const common = { stroke: "currentColor", strokeWidth: 1.1, fill: "none" } as const;
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden className="text-haldi">
      <rect x="5" y="5" width="36" height="36" rx="1.5" {...common} />
      {part === "body" &&
        [13, 23, 33].flatMap((x) =>
          [14, 26, 38].map((y) => <path key={`${x}${y}`} d={`M${x} ${y - 4}c2 2 2 4 0 6c-2-2-2-4 0-6z`} {...common} />),
        )}
      {part === "border" && (
        <>
          <path d="M5 33h36M5 37h36" {...common} />
          {[9, 15, 21, 27, 33, 39].map((x) => (
            <path key={x} d={`M${x} 33l2 2-2 2-2-2z`} {...common} />
          ))}
        </>
      )}
      {part === "pallu" && (
        <>
          <path d="M5 26h36M5 29h36M5 32h36" {...common} />
          {[11, 19, 27, 35].map((x) => (
            <path key={x} d={`M${x} 41v4`} {...common} />
          ))}
          <path d="M23 10c4 3 4 7 0 10c-4-3-4-7 0-10z" {...common} />
        </>
      )}
      {part === "blouse" && <path d="M15 13l8 5 8-5 6 6-5 4v14H16V23l-5-4z" {...common} />}
    </svg>
  );
}
