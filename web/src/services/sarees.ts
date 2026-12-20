import type { BlouseSource, Crop, Part, Saree } from "@/types/saree";
import { request, sendFile, sendJson } from "./http";

/** An empty saree; its parts are uploaded one by one. */
export const createSaree = () => request<Saree>("/api/sarees/manual", { method: "POST" });

/** Auto mode (hidden): a saree with its parts found in one photo of the whole saree. */
export const createSareeFromPhoto = (file: File) => sendFile<Saree>("/api/sarees", "POST", file, file.name);

export const getSaree = (id: string) => request<Saree>(`/api/sarees/${id}`, { cache: "no-store" });

/** Upload or replace the photo of one part. */
export const uploadPart = (id: string, part: Part, file: File) => sendFile<Saree>(`/api/sarees/${id}/swatches/${part}`, "PUT", file, file.name);

/** Use only an area of a part's photo, turned. */
export const cropPart = (id: string, part: Part, crop: Crop) => sendJson<Saree>(`/api/sarees/${id}/swatches/${part}/crop`, "PUT", crop);

/** Auto mode: swap the body and pallu when the detector mixed them up. */
export const swapBodyPallu = (id: string) => request<Saree>(`/api/sarees/${id}/swap`, { method: "POST" });

/** Auto mode: make the blouse from another part. */
export const setBlouseSource = (id: string, source: Exclude<BlouseSource, "custom">) =>
  sendJson<Saree>(`/api/sarees/${id}/blouse`, "PUT", { source });
