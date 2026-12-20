import { request } from "./http";

/** The API version this studio needs (see API_VERSION in api/app/config.py). */
export const REQUIRED_API_VERSION = 5;

/** The running server's version, and whether a Gemini key is set up for AI draping. */
export const getHealth = () =>
  request<{ status: string; version?: number; ai?: boolean }>("/api/health", { cache: "no-store" }).then((h) => ({
    version: h.version ?? 1,
    ai: Boolean(h.ai),
  }));
