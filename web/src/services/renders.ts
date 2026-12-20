import type { Engine, LookSettings, RenderResult } from "@/types/render";
import { apiUrl, sendJson } from "./http";

/** Make one look: a pose, or "full-saree". `regenerate` (AI only) makes a fresh drape. */
export const renderLook = (sareeId: string, templateId: string, look: LookSettings, engine: Engine = "local", regenerate = false) =>
  sendJson<RenderResult>(`/api/sarees/${sareeId}/render`, "POST", { template_id: templateId, engine, regenerate, ...look });

/** Link that downloads the given finished looks as one ZIP. */
export const downloadAllUrl = (sareeId: string, files: string[]) => apiUrl(`/api/sarees/${sareeId}/download`, { files });
