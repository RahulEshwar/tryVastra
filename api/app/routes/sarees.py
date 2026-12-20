"""Sarees and their parts: create, upload, crop, swap."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from PIL import Image

from .. import storage
from ..saree import analyse
from ..schemas import BlouseRequest, Crop, SareeInfo
from ..storage import PARTS, Part
from .common import read_upload, saree_or_404

router = APIRouter(prefix="/api/sarees", tags=["sarees"])


def saree_info(d: Path) -> SareeInfo:
    meta = storage.read_meta(d)
    v = meta["version"]  # in every URL, so the browser fetches an image again after it changes
    return SareeInfo(
        id=d.name,
        mode=meta["mode"],
        photo_url=storage.url(d, "photo.png") if (d / "photo.png").exists() else None,
        swatches={p: storage.url(d, f"{p}.png?v={v}") for p in PARTS if storage.has_swatch(d, p)},
        sources={p: storage.url(d, f"src_{p}.png?v={v}") for p in PARTS if storage.has_source(d, p)},
        crops=meta.get("crops", {}),
        blouse_source=meta["blouse_source"],
    )


@router.post("", response_model=SareeInfo)
async def create_from_one_photo(file: UploadFile = File(...)) -> SareeInfo:
    """Auto mode (hidden in the studio for now): find body, pallu and border in one photo of the whole saree."""
    photo = await read_upload(file)
    found = analyse(photo)
    d = storage.new_saree("auto")
    photo.save(d / "photo.png")
    for part in ("body", "pallu", "border"):
        storage.write_part(d, part, Image.fromarray(found.raw[part]))
    storage.refresh_blouse(d, "pallu")
    found.zones.save(d / "zones.png")
    return saree_info(d)


@router.post("/manual", response_model=SareeInfo)
def create_empty() -> SareeInfo:
    """Manual mode: an empty saree; the parts are uploaded one by one."""
    return saree_info(storage.new_saree("manual"))


@router.get("/{saree_id}", response_model=SareeInfo)
def get_saree(saree_id: str) -> SareeInfo:
    return saree_info(saree_or_404(saree_id))


@router.put("/{saree_id}/swatches/{part}", response_model=SareeInfo)
async def upload_part(saree_id: str, part: Part, file: UploadFile = File(...)) -> SareeInfo:
    """Upload (or replace) the photo of one part."""
    d = saree_or_404(saree_id)
    storage.write_part(d, part, await read_upload(file))
    meta = storage.read_meta(d)
    if part == "blouse":
        storage.bump(d, blouse_source="custom")
        return saree_info(d)
    # Auto mode makes the blouse from another part. In manual mode the blouse is only ever what the
    # user uploaded; a missing blouse is borrowed from the pallu or body when draping.
    if meta["mode"] == "auto" and part == meta["blouse_source"]:
        storage.refresh_blouse(d, part)
    storage.bump(d)
    return saree_info(d)


@router.put("/{saree_id}/swatches/{part}/crop", response_model=SareeInfo)
def crop_part(saree_id: str, part: Part, crop: Crop) -> SareeInfo:
    """Use only an area of the part's photo, and turn it, when the automatic cut picks the wrong area."""
    d = saree_or_404(saree_id)
    if not storage.has_source(d, part):
        raise HTTPException(409, f"Add the {part} first")
    crop.w, crop.h = min(crop.w, 1 - crop.x), min(crop.h, 1 - crop.y)  # keep the box inside the photo
    storage.set_crop(d, part, crop.model_dump())
    meta = storage.read_meta(d)
    if meta["mode"] == "auto" and part == meta["blouse_source"]:
        storage.refresh_blouse(d, part)
    storage.bump(d)
    return saree_info(d)


@router.post("/{saree_id}/swap", response_model=SareeInfo)
def swap_body_pallu(saree_id: str) -> SareeInfo:
    """Auto mode: the detector takes the largest area as the body; this fixes it when the pallu fills the photo."""
    d = saree_or_404(saree_id)
    if not (storage.has_source(d, "body") and storage.has_source(d, "pallu")):
        raise HTTPException(409, "Both body and pallu are needed to swap them")
    storage.swap_body_pallu(d)
    storage.refresh_blouse(d, storage.read_meta(d)["blouse_source"])
    storage.bump(d)
    return saree_info(d)


@router.put("/{saree_id}/blouse", response_model=SareeInfo)
def set_blouse(saree_id: str, req: BlouseRequest) -> SareeInfo:
    """Auto mode: make the blouse from the pallu, body or border."""
    d = saree_or_404(saree_id)
    if not storage.has_source(d, req.source):
        raise HTTPException(409, f"Add the {req.source} first")
    storage.refresh_blouse(d, req.source)
    storage.bump(d, blouse_source=req.source)
    return saree_info(d)
