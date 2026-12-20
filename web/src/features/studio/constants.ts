import type { LookSettings } from "@/types/render";
import type { Crop, Part } from "@/types/saree";

/** The look after the poses: the whole saree laid out flat (always drawn by the built-in engine). */
export const FULL_SAREE = "full-saree";

/** Looks drawn at the same time. */
export const PARALLEL_RENDERS = 3;

/** Wait this long after the last slider move before drawing again. */
export const LOOK_DEBOUNCE_MS = 450;

export const IMAGE_TYPES = "image/png,image/jpeg,image/webp";

/** The upload slots, in the order the user fills them. Only the body is required. */
export const PART_SLOTS: { part: Part; label: string; hint: string; optional?: boolean }[] = [
  { part: "body", label: "Body", hint: "A close-up of the main fabric" },
  { part: "border", label: "Border", hint: "The zari edge", optional: true },
  { part: "pallu", label: "Pallu", hint: "The decorated end, flat", optional: true },
  { part: "blouse", label: "Blouse", hint: "The blouse piece", optional: true },
];

/** The whole photo, unturned: no crop. */
export const WHOLE_PHOTO: Crop = { x: 0, y: 0, w: 1, h: 1, rotate: 0 };

export const DEFAULT_LOOK: LookSettings = { bg_hex: "EFE8DF", brightness: 1, folds: 1, shadow: 0.5, pattern: 1 };

export const BACKGROUNDS = [
  { hex: "EFE8DF", name: "Ivory" },
  { hex: "D9D2C7", name: "Stone" },
  { hex: "F1DEDA", name: "Blush" },
  { hex: "DDE3D6", name: "Sage" },
  { hex: "FFFFFF", name: "White" },
  { hex: "2B2724", name: "Charcoal" },
];

/** The look sliders. `drawn`: only the built-in engine draws the fabric itself; the AI sets its own motifs and folds. */
export const LOOK_SLIDERS: { key: Exclude<keyof LookSettings, "bg_hex">; label: string; hint: string; min: number; max: number; step: number; drawn?: boolean }[] = [
  { key: "pattern", label: "Motif size", hint: "How big the saree's motifs look on the model", min: 0.5, max: 2, step: 0.05, drawn: true },
  { key: "folds", label: "Fold depth", hint: "How strongly the fabric follows the drape's folds and shadows", min: 0, max: 2, step: 0.05, drawn: true },
  { key: "brightness", label: "Brightness", hint: "Lighter or darker fabric", min: 0.7, max: 1.3, step: 0.02 },
  { key: "shadow", label: "Floor shadow", hint: "The soft shadow under the model", min: 0, max: 1, step: 0.05 },
];
