import { API_BASE } from "@/config/env";

/** A failed request, with the server's HTTP status (for example 402: AI draping needs billing). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Full URL of a file the API serves (photos, swatches, finished looks). */
export const fileUrl = (path: string) => `${API_BASE}${path}`;

/** Full URL of an API path, with query parameters (repeated keys for arrays). */
export function apiUrl(path: string, query: Record<string, string | string[]> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) for (const v of [value].flat()) params.append(key, v);
  const qs = params.toString();
  return `${API_BASE}${path}${qs ? `?${qs}` : ""}`;
}

/** Call the API and return its JSON. Errors carry the server's message. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new Error("Can't reach the tryVastra server. Is the API running (npm run dev)?");
  }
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

export const sendJson = <T>(path: string, method: "POST" | "PUT", body: unknown) =>
  request<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function sendFile<T>(path: string, method: "POST" | "PUT", file: Blob, name = "image.png") {
  const form = new FormData();
  form.append("file", file, name);
  return request<T>(path, { method, body: form });
}
