/** Where the tryVastra API runs. Set NEXT_PUBLIC_API_URL in web/.env.local to change it (see .env.example). */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
