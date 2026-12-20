/** The colours that mark each saree region on a pose; must match REGIONS in api/app/templates.py. */
export const REGION_COLOURS = {
  pallu: "#e11d48",
  body: "#2563eb",
  blouse: "#16a34a",
  border: "#f59e0b",
} as const;

export type RegionName = keyof typeof REGION_COLOURS;
