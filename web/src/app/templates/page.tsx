"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { fileUrl, listTemplates, type TemplateInfo } from "@/lib/api";

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<TemplateInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listTemplates()
      .then(setTemplates)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load poses"));
  }, []);

  return (
    <>
    <SiteHeader />
    <main className="mx-auto w-full max-w-6xl px-5 py-12">
      <p className="eyebrow">Poses</p>
      <h1 className="mt-3 mb-2 font-display text-4xl font-medium">Model poses</h1>
      <p className="mb-8 max-w-2xl text-sm text-muted">
        Each pose has its saree regions (pallu, body, blouse, border) marked once. Open a pose to fine-tune its
        regions with the brush; changes apply to every saree from then on.
      </p>

      {error && (
        <div role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {templates?.map((t) => (
          <Link
            key={t.id}
            href={`/templates/${t.id}`}
            className="overflow-hidden rounded-sm border border-line bg-paper transition hover:border-gold"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fileUrl(t.photo_url)} alt={t.name} className="aspect-[3/4] w-full object-cover" />
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-sm font-medium">{t.name}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  !t.prepared
                    ? "bg-stone-100 text-stone-500"
                    : t.regions_source === "auto"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-green-100 text-green-800"
                }`}
              >
                {!t.prepared ? "Not prepared" : t.regions_source === "auto" ? "Auto guess" : "Ready"}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </main>
    </>
  );
}
