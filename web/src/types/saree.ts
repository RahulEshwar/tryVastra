export type Part = "body" | "pallu" | "border" | "blouse";

/** Where the blouse fabric comes from: the user's own upload, or (auto mode) another part. */
export type BlouseSource = "pallu" | "body" | "border" | "custom";

/** "manual": parts uploaded one by one. "auto": found in one photo of the whole saree (hidden for now). */
export type SareeMode = "manual" | "auto";

/** Area of the uploaded photo to use, as fractions of its size, then turned clockwise. */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate: 0 | 90 | 180 | 270;
}

export interface Saree {
  id: string;
  mode: SareeMode;
  /** Auto mode only: the one photo of the whole saree. */
  photo_url: string | null;
  /** The prepared fabric of each part added so far. */
  swatches: Partial<Record<Part, string>>;
  /** The photo the user uploaded for each part. */
  sources: Partial<Record<Part, string>>;
  crops: Partial<Record<Part, Crop>>;
  blouse_source: BlouseSource;
}
