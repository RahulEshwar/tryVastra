"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import MaskEditor from "@/components/MaskEditor";
import SiteHeader from "@/components/SiteHeader";
import { fileUrl, listTemplates, saveRegions, type TemplateInfo } from "@/lib/api";

export default function TemplateEditor() {
  const { id } = useParams<{ id: string }>();
  const [template, setTemplate] = useState<TemplateInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    listTemplates()
      .then((all) => {
        const found = all.find((t) => t.id === id);
        if (found) setTemplate(found);
        else setMessage({ ok: false, text: "Pose not found" });
      })
      .catch((err) => setMessage({ ok: false, text: err instanceof Error ? err.message : "Could not load pose" }));
  }, [id]);

  const onSave = async (mask: Blob) => {
    setBusy(true);
    setMessage(null);
    try {
      await saveRegions(id, mask);
      setMessage({ ok: true, text: "Regions saved." });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Save failed" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <SiteHeader />
    <main className="mx-auto w-full max-w-6xl px-5 py-12">
      <Link href="/templates" className="text-sm text-muted hover:text-ink">← All poses</Link>
      <h1 className="mt-3 mb-6 font-display text-4xl font-medium">{template?.name ?? "Pose"}: saree regions</h1>

      {message && (
        <div
          role={message.ok ? "status" : "alert"}
          className={`mb-4 rounded-md border px-3 py-2 text-sm ${
            message.ok ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}

      {template && !template.prepared && (
        <p className="text-sm text-stone-600">
          This pose has not been prepared yet. Run <code>npm run prepare:poses -- {template.id}</code>.
        </p>
      )}

      {template?.prepared && (
        <MaskEditor
          photoUrl={fileUrl(template.photo_url)}
          regionsUrl={template.regions_url ? fileUrl(template.regions_url) : null}
          busy={busy}
          onSave={onSave}
        />
      )}
    </main>
    </>
  );
}
