"""Sarees on disk. Each saree is one folder, storage/sarees/<id>/:

  meta.json         {"mode": "auto" | "manual", "blouse_source": ..., "version": n, "crops": {part: crop}}
  src_<part>.png    the photo the user uploaded for that part (kept as is)
  <part>.png        the fabric swatch prepared from it, which the local engine drapes
  photo.png         auto mode only: the one photo of the whole saree
  renders/          finished looks (JPG)
  ai/               auto-saved Gemini drapes, one per pose and saree version

`version` goes up on every change, so URLs and AI drapes from an older version are never reused.
"""
from __future__ import annotations

import io
import json
import uuid
import zipfile
from pathlib import Path
from typing import Literal

import numpy as np
from PIL import Image

from .config import SAREES
from .saree import prepare_swatch

PARTS = ("body", "pallu", "border", "blouse")
Part = Literal["body", "pallu", "border", "blouse"]

# Clockwise turns, as PIL transposes.
_TURNS = {90: Image.Transpose.ROTATE_270, 180: Image.Transpose.ROTATE_180, 270: Image.Transpose.ROTATE_90}


# --- Folders and meta -----------------------------------------------------------


def new_saree(mode: str) -> Path:
    d = SAREES / uuid.uuid4().hex
    d.mkdir(parents=True)
    (d / "meta.json").write_text(json.dumps({"mode": mode, "blouse_source": "pallu", "version": 1}))
    return d


def find_saree(saree_id: str) -> Path | None:
    """The saree's folder, or None if it doesn't exist. Raises ValueError for an id that isn't one."""
    if not saree_id.isalnum():
        raise ValueError("Invalid saree id")
    d = SAREES / saree_id
    return d if (d / "meta.json").exists() else None


def read_meta(d: Path) -> dict:
    return json.loads((d / "meta.json").read_text())


def set_meta(d: Path, **fields) -> None:
    (d / "meta.json").write_text(json.dumps(read_meta(d) | fields))


def bump(d: Path, **fields) -> None:
    """Save fields and mark the saree as changed."""
    set_meta(d, **fields, version=read_meta(d)["version"] + 1)


def has_source(d: Path, part: str) -> bool:
    return (d / f"src_{part}.png").exists()


def has_swatch(d: Path, part: str) -> bool:
    return (d / f"{part}.png").exists()


# --- Parts --------------------------------------------------------------------------


def source(d: Path, part: str) -> Image.Image:
    """The uploaded photo of a part, with the user's crop and rotation applied."""
    img = Image.open(d / f"src_{part}.png").convert("RGB")
    crop = read_meta(d).get("crops", {}).get(part)
    if crop:
        w, h = img.size
        x0, y0 = round(crop["x"] * w), round(crop["y"] * h)
        x1, y1 = min(w, round((crop["x"] + crop["w"]) * w)), min(h, round((crop["y"] + crop["h"]) * h))
        img = img.crop((x0, y0, max(x1, x0 + 8), max(y1, y0 + 8)))
        if crop["rotate"]:
            img = img.transpose(_TURNS[crop["rotate"]])
    return img


def _prepare(d: Path, part: str) -> None:
    """Derive the swatch the local engine uses from the (cropped) source."""
    Image.fromarray(prepare_swatch(part, source(d, part))).save(d / f"{part}.png")


def write_part(d: Path, part: str, photo: Image.Image) -> None:
    """Save a newly uploaded photo for a part (it starts uncropped) and prepare its swatch."""
    photo.save(d / f"src_{part}.png")
    crops = read_meta(d).get("crops", {})
    crops.pop(part, None)
    set_meta(d, crops=crops)
    _prepare(d, part)


def set_crop(d: Path, part: str, crop: dict) -> None:
    """Use only an area of the part's photo, turned; the whole photo unturned removes the crop."""
    crops = read_meta(d).get("crops", {})
    if crop == {"x": 0, "y": 0, "w": 1, "h": 1, "rotate": 0}:
        crops.pop(part, None)
    else:
        crops[part] = crop
    set_meta(d, crops=crops)
    _prepare(d, part)


def refresh_blouse(d: Path, from_part: str) -> None:
    """Auto mode: make the blouse from another part ("custom" means the user uploaded their own)."""
    if from_part == "custom":
        return
    if not has_source(d, from_part):
        (d / "blouse.png").unlink(missing_ok=True)
        return
    img = source(d, from_part)
    if from_part == "border":
        # A border strip is too thin to dress a blouse; use its colour as a plain fabric.
        colour = np.median(np.asarray(img).reshape(-1, 3), axis=0).astype(np.uint8)
        Image.fromarray(np.full((64, 64, 3), colour, np.uint8)).save(d / "blouse.png")
    else:
        Image.fromarray(prepare_swatch("blouse", img)).save(d / "blouse.png")


def swap_body_pallu(d: Path) -> None:
    """Swap the body and pallu photos (and their crops)."""
    body, pallu = Image.open(d / "src_body.png"), Image.open(d / "src_pallu.png")
    body.load()
    pallu.load()
    pallu.save(d / "src_body.png")
    body.save(d / "src_pallu.png")
    crops = read_meta(d).get("crops", {})
    swapped = {"body": crops.get("pallu"), "pallu": crops.get("body")}
    kept = {k: v for k, v in crops.items() if k not in swapped}
    set_meta(d, crops=kept | {k: v for k, v in swapped.items() if v})
    _prepare(d, "body")
    _prepare(d, "pallu")


# --- What the engines need --------------------------------------------------------


def fabrics(d: Path) -> dict[str, Image.Image | None]:
    """Swatches for the local engine, with stand-ins for missing parts:
    pallu -> the body; blouse -> the pallu, else the body; border -> None (the pose photo's own)."""

    def swatch(part: str) -> Image.Image | None:
        return Image.open(d / f"{part}.png") if has_swatch(d, part) else None

    pallu = swatch("pallu") or Image.fromarray(prepare_swatch("pallu", source(d, "body")))
    blouse = swatch("blouse") or Image.fromarray(prepare_swatch("blouse", source(d, "pallu" if has_swatch(d, "pallu") else "body")))
    return {"body": swatch("body"), "pallu": pallu, "blouse": blouse, "border": swatch("border")}


def source_photos(d: Path) -> dict[str, Image.Image]:
    """The (cropped) uploaded photos, for the AI engine: they carry more of the real fabric than the swatches."""
    return {p: source(d, p) for p in PARTS if has_source(d, p)}


def ai_cache(d: Path, template_id: str) -> Path:
    return d / "ai" / f"{template_id}-v{read_meta(d)['version']}"


# --- Finished looks ----------------------------------------------------------------


def save_render(d: Path, template_id: str, image: Image.Image) -> str:
    """Save a finished look; returns its file name."""
    renders = d / "renders"
    renders.mkdir(exist_ok=True)
    name = f"{template_id}-{uuid.uuid4().hex[:8]}.jpg"
    image.save(renders / name, quality=92)
    return name


def zip_renders(d: Path, names: list[str]) -> io.BytesIO:
    """A ZIP of finished looks, named by pose. Only files inside renders/ are included."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as zf:
        for name in names:
            p = d / "renders" / Path(name).name  # strip any path parts
            if p.exists():
                zf.write(p, arcname=f"tryvastra-{name.rsplit('-', 1)[0]}.jpg")
    buf.seek(0)
    return buf


def url(d: Path, file: str) -> str:
    """Where the browser fetches a file of this saree (served from /files)."""
    return f"/files/sarees/{d.name}/{file}"
