import type { Pose } from "@/types/pose";
import { request, sendFile } from "./http";

export const listPoses = () => request<Pose[]>("/api/templates", { cache: "no-store" });

/** Save the regions painted in the pose editor (a PNG the size of the pose photo). */
export const saveRegions = (poseId: string, mask: Blob) => sendFile<{ status: string }>(`/api/templates/${poseId}/regions`, "PUT", mask, "regions.png");
