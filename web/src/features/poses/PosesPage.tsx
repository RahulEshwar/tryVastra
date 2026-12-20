"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/layout/SiteHeader";
import Alert from "@/components/ui/Alert";
import { errorMessage } from "@/lib/errors";
import { fileUrl } from "@/services/http";
import { listPoses } from "@/services/poses";
import type { Pose } from "@/types/pose";

/** Admin: every model pose and whether its saree regions are ready. */
export default function PosesPage() {
  const [poses, setPoses] = useState<Pose[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listPoses()
      .then(setPoses)
      .catch((err) => setError(errorMessage(err, "Could not load poses")));
  }, []);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 py-12">
        <p className="eyebrow">Poses</p>
        <h1 className="mt-3 mb-2 font-display text-4xl font-medium">Model poses</h1>
        <p className="mb-8 max-w-2xl text-sm text-muted">
          Each pose has its saree regions (pallu, body, blouse, border) marked once. Open a pose to fine-tune its regions with the brush; changes
          apply to every saree from then on.
        </p>

        {error && <Alert className="mb-4">{error}</Alert>}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {poses?.map((p) => (
            <Link key={p.id} href={`/templates/${p.id}`} className="overflow-hidden rounded-sm border border-line bg-paper transition hover:border-gold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(p.photo_url)} alt={p.name} className="aspect-[3/4] w-full object-cover" />
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-sm font-medium">{p.name}</span>
                <PoseStatus pose={p} />
              </div>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}

function PoseStatus({ pose }: { pose: Pose }) {
  const [label, tone] = !pose.prepared
    ? ["Not prepared", "bg-stone-100 text-stone-500"]
    : pose.regions_source === "auto"
      ? ["Auto guess", "bg-amber-100 text-amber-900"]
      : ["Ready", "bg-green-100 text-green-800"];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}
