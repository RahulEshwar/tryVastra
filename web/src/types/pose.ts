/** A model pose (a "template" in the API). */
export interface Pose {
  id: string;
  name: string;
  /** Has a person cut-out and marked saree regions, so it can be draped. */
  prepared: boolean;
  regions_source: "auto" | "curated" | "edited" | null;
  photo_url: string;
  regions_url: string | null;
}
