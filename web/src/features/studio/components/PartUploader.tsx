"use client";

import { useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Lightbox, { type LightboxItem } from "@/components/ui/Lightbox";
import { fileUrl } from "@/services/http";
import type { Crop, Part, Saree } from "@/types/saree";
import { IMAGE_TYPES, PART_SLOTS, WHOLE_PHOTO } from "../constants";
import CropEditor from "./CropEditor";
import PartTile from "./PartTile";

interface Props {
  saree: Saree | null;
  uploading: Part | null;
  onUpload: (part: Part, file: File) => void;
  onCrop: (part: Part, crop: Crop) => void;
}

/** The four upload slots, plus the large view and the crop editor they open. */
export default function PartUploader({ saree, uploading, onUpload, onCrop }: Props) {
  const inputs = useRef<Partial<Record<Part, HTMLInputElement | null>>>({});
  const [editing, setEditing] = useState<Part | null>(null);
  const [viewing, setViewing] = useState<Part | null>(null);
  const [viewIndex, setViewIndex] = useState(0);

  const pick = (part: Part) => !uploading && inputs.current[part]?.click();
  const label = (part: Part) => PART_SLOTS.find((s) => s.part === part)?.label ?? part;

  const openViewer = (part: Part) => {
    setViewIndex(0);
    setViewing(part);
  };

  // Large view of one part: the photo as uploaded, and the fabric prepared from it.
  const viewItems: LightboxItem[] = [];
  if (viewing && saree) {
    const photo = saree.sources[viewing];
    const fabric = saree.swatches[viewing];
    if (photo) viewItems.push({ id: "photo", name: `${label(viewing)}: your photo`, url: fileUrl(photo) });
    if (fabric) viewItems.push({ id: "fabric", name: `${label(viewing)}: prepared fabric`, url: fileUrl(fabric) });
  }
  const editingSource = editing && saree?.sources[editing];

  return (
    <>
      <ol className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {PART_SLOTS.map((slot, i) => (
          <PartTile
            key={slot.part}
            {...slot}
            number={i + 1}
            swatch={saree?.swatches[slot.part]}
            adjusted={Boolean(saree?.crops[slot.part])}
            canAdjust={Boolean(saree?.sources[slot.part])}
            busy={uploading === slot.part}
            onPick={() => pick(slot.part)}
            onDropFile={(file) => !uploading && onUpload(slot.part, file)}
            onView={() => openViewer(slot.part)}
            onAdjust={() => setEditing(slot.part)}
          />
        ))}
      </ol>

      {/* One hidden file picker per part, opened by its tile or by Replace in the large view. */}
      {PART_SLOTS.map(({ part }) => (
        <input
          key={part}
          ref={(el) => {
            inputs.current[part] = el;
          }}
          type="file"
          accept={IMAGE_TYPES}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onUpload(part, file);
          }}
        />
      ))}

      {editing && editingSource && (
        <CropEditor
          label={label(editing)}
          src={fileUrl(editingSource)}
          initial={saree?.crops[editing] ?? WHOLE_PHOTO}
          onClose={() => setEditing(null)}
          onSave={(crop) => {
            setEditing(null);
            onCrop(editing, crop);
          }}
        />
      )}

      {viewing && viewItems.length > 0 && (
        <Lightbox
          items={viewItems}
          index={Math.min(viewIndex, viewItems.length - 1)}
          onIndex={setViewIndex}
          onClose={() => setViewing(null)}
          actions={() => (
            <>
              {saree?.sources[viewing] && (
                <Button
                  variant="ghostDark"
                  size="sm"
                  onClick={() => {
                    setViewing(null);
                    setEditing(viewing);
                  }}
                >
                  Adjust
                </Button>
              )}
              <Button
                variant="gold"
                size="sm"
                onClick={() => {
                  setViewing(null);
                  pick(viewing);
                }}
              >
                Replace
              </Button>
            </>
          )}
        />
      )}
    </>
  );
}
