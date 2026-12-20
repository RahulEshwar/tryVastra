"""Model poses (called templates in the code): list them, and save regions painted in the pose editor."""
from __future__ import annotations

import io

from fastapi import APIRouter, File, HTTPException, UploadFile
from PIL import Image

from ..config import TEMPLATES
from ..schemas import TemplateInfo
from ..templates import labels_to_rgba, list_templates, rgba_to_labels, write_meta
from .common import pose_or_404

router = APIRouter(prefix="/api/templates", tags=["poses"])


@router.get("", response_model=list[TemplateInfo])
def list_poses() -> list[TemplateInfo]:
    out = []
    for t in list_templates():
        regions = TEMPLATES / t["id"] / "regions.png"
        version = int(regions.stat().st_mtime) if regions.exists() else 0
        out.append(
            TemplateInfo(
                **t,
                photo_url=f"/template-files/{t['id']}/photo.png",
                # Version query string so the browser fetches the regions again after an edit.
                regions_url=f"/template-files/{t['id']}/regions.png?v={version}" if regions.exists() else None,
            )
        )
    return out


@router.put("/{template_id}/regions")
async def save_regions(template_id: str, file: UploadFile = File(...)) -> dict[str, str]:
    d = pose_or_404(template_id)
    try:
        painted = Image.open(io.BytesIO(await file.read()))
    except Exception as exc:
        raise HTTPException(400, "Could not read the mask image") from exc
    if painted.size != Image.open(d / "photo.png").size:
        raise HTTPException(422, "Mask size must match the photo")
    # Round-trip through labels so soft brush edges snap to exact region colours.
    labels_to_rgba(rgba_to_labels(painted)).save(d / "regions.png")
    write_meta(d, regions_source="edited")
    return {"status": "saved"}
