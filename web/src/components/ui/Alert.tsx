import type { ReactNode } from "react";

const TONES = {
  error: "border-red-200 bg-red-50 text-red-800",
  warning: "border-haldi bg-haldi/15 text-ink",
  success: "border-green-300 bg-green-50 text-green-800",
};

/** A message box. Errors are announced at once; other tones politely. */
export default function Alert({ tone = "error", className = "", children }: { tone?: keyof typeof TONES; className?: string; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-md border px-4 py-3 text-sm ${TONES[tone]} ${className}`}>
      {children}
    </div>
  );
}
