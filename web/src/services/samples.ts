import type { Part } from "@/types/saree";

/** The parts of the sample saree, in upload order. The photos live in web/public/sarees/. */
export const SAMPLE_PARTS: Part[] = ["body", "border", "pallu", "blouse"];

/** One sample photo, as a file ready to upload. */
export async function getSamplePhoto(part: Part): Promise<File> {
  const res = await fetch(`/sarees/${part}.jpg`);
  if (!res.ok) throw new Error("Could not load the sample saree");
  return new File([await res.blob()], `sample-${part}.jpg`, { type: "image/jpeg" });
}
