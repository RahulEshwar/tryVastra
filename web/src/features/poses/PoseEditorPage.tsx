"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/layout/SiteHeader";
import Alert from "@/components/ui/Alert";
import { errorMessage } from "@/lib/errors";
import { fileUrl } from "@/services/http";
import { listPoses, saveRegions } from "@/services/poses";
import type { Pose } from "@/types/pose";
import MaskEditor from "./MaskEditor";

/** Admin: paint one pose's saree regions with the brush. */
export default function PoseEditorPage() {
  const { id } = useParams<{ id: string }>();
  const [pose, setPose] = useState<Pose | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    listPoses()
      .then((all) => {
        const found = all.find((p) => p.id === id);
        if (found) setPose(found);
        else setMessage({ ok: false, text: "Pose not found" });
      })
      .catch((err) => setMessage({ ok: false, text: errorMessage(err, "Could not load pose") }));
  }, [id]);

  const onSave = async (mask: Blob) => {
    setBusy(true);
    setMessage(null);
    try {
      await saveRegions(id, mask);
      setMessage({ ok: true, text: "Regions saved." });
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err, "Save failed") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 py-12">
        <Link href="/templates" className="text-sm text-muted hover:text-ink">
          ← All poses
        </Link>
        <h1 className="mt-3 mb-6 font-display text-4xl font-medium">{pose?.name ?? "Pose"}: saree regions</h1>

        {message && (
          <Alert tone={message.ok ? "success" : "error"} className="mb-4">
            {message.text}
          </Alert>
        )}

        {pose && !pose.prepared && (
          <p className="text-sm text-stone-600">
            This pose has not been prepared yet. Run <code>npm run prepare:poses -- {pose.id}</code>.
          </p>
        )}

        {pose?.prepared && (
          <MaskEditor photoUrl={fileUrl(pose.photo_url)} regionsUrl={pose.regions_url ? fileUrl(pose.regions_url) : null} busy={busy} onSave={onSave} />
        )}
      </main>
    </>
  );
}
