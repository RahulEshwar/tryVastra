export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const fileUrl = (path: string) => `${API_BASE}${path}`;

/** A failed request, with the server's HTTP status (402: AI draping needs billing). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      // keep the default message
    }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new Error("Can't reach the tryVastra server. Is the API running (npm run dev)?");
  }
  return parse<T>(res);
}

/** The API version this studio needs (see API_VERSION in api/app/main.py). */
export const REQUIRED_API_VERSION = 5;

/** The running server's version, and whether a Gemini key is set up for AI draping. */
export const getHealth = () =>
  request<{ status: string; version?: number; ai?: boolean }>("/api/health", { cache: "no-store" }).then((h) => ({
    version: h.version ?? 1,
    ai: Boolean(h.ai),
  }));

// --- Sarees ----------------------------------------------------------------

export type Part = "body" | "pallu" | "border" | "blouse";
export type BlouseSource = "pallu" | "body" | "border" | "custom";

export interface Saree {
  id: string;
  mode: "auto" | "manual";
  photo_url: string | null;
  /** Only the parts that exist so far. */
  swatches: Partial<Record<Part, string>>;
  /** The uploaded photo behind each part. */
  sources: Partial<Record<Part, string>>;
  crops: Partial<Record<Part, Crop>>;
  blouse_source: BlouseSource;
}

/** Area of the uploaded photo to use, as fractions of its size, then turned clockwise. */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate: 0 | 90 | 180 | 270;
}

export const WHOLE_PHOTO: Crop = { x: 0, y: 0, w: 1, h: 1, rotate: 0 };

function fileForm(file: Blob, name = "image.png") {
  const form = new FormData();
  form.append("file", file, name);
  return form;
}

export const createSaree = (file: File) =>
  request<Saree>("/api/sarees", { method: "POST", body: fileForm(file, file.name) });

export const createManualSaree = () => request<Saree>("/api/sarees/manual", { method: "POST" });

export const getSaree = (id: string) => request<Saree>(`/api/sarees/${id}`, { cache: "no-store" });

export const swapBodyPallu = (id: string) => request<Saree>(`/api/sarees/${id}/swap`, { method: "POST" });

export const setBlouse = (id: string, source: Exclude<BlouseSource, "custom">) =>
  request<Saree>(`/api/sarees/${id}/blouse`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source }),
  });

export const uploadPart = (id: string, part: Part, file: File) =>
  request<Saree>(`/api/sarees/${id}/swatches/${part}`, { method: "PUT", body: fileForm(file, file.name) });

export const cropPart = (id: string, part: Part, crop: Crop) =>
  request<Saree>(`/api/sarees/${id}/swatches/${part}/crop`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(crop),
  });

export interface Look {
  bg_hex: string;
  brightness: number;
  folds: number;
  shadow: number;
  pattern: number;
}

export interface RenderResult {
  template_id: string;
  url: string;
  file: string;
}

/** "ai": Gemini drapes the poses; "local": the free built-in drape. */
export type Engine = "ai" | "local";

export const renderPose = (id: string, templateId: string, look: Look, engine: Engine = "local", regenerate = false) =>
  request<RenderResult>(`/api/sarees/${id}/render`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ template_id: templateId, engine, regenerate, ...look }),
  });

export const downloadAllUrl = (id: string, files: string[]) =>
  `${API_BASE}/api/sarees/${id}/download?${files.map((f) => `files=${encodeURIComponent(f)}`).join("&")}`;

// --- Model poses -------------------------------------------------------------

export interface TemplateInfo {
  id: string;
  name: string;
  prepared: boolean;
  regions_source: "auto" | "curated" | "edited" | null;
  photo_url: string;
  regions_url: string | null;
}

export const listTemplates = () => request<TemplateInfo[]>("/api/templates", { cache: "no-store" });

export async function saveRegions(templateId: string, mask: Blob): Promise<void> {
  await request(`/api/templates/${templateId}/regions`, { method: "PUT", body: fileForm(mask, "regions.png") });
}

/** Region colours; must match REGIONS in api/app/templates.py. */
export const REGION_COLOURS = {
  pallu: "#e11d48",
  body: "#2563eb",
  blouse: "#16a34a",
  border: "#f59e0b",
} as const;
export type RegionName = keyof typeof REGION_COLOURS;
