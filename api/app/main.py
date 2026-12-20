"""tryVastra API: analyse a saree photo and drape it on model poses."""
from __future__ import annotations

import io
import json
import threading
import uuid
import zipfile
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import numpy as np
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel, Field

from . import ai_drape
from .fullsaree import compose_full_saree
from .imaging import load_as_srgb
from .render import RenderParams, render, warm_pose_cache
from .saree import analyse, prepare_swatch
from .templates import TEMPLATES, labels_to_rgba, list_templates, rgba_to_labels, template_dir, write_meta

STORAGE = Path(__file__).resolve().parent.parent / "storage"
SAREES = STORAGE / "sarees"
SAREES.mkdir(parents=True, exist_ok=True)

@asynccontextmanager
async def lifespan(_: FastAPI):
    # Building a pose's shading takes a few seconds; do it in the background at startup
    # so the first saree a user uploads renders at full speed.
    threading.Thread(target=warm_pose_cache, daemon=True).start()
    yield


app = FastAPI(title="tryVastra API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/files", StaticFiles(directory=STORAGE), name="files")
app.mount("/template-files", StaticFiles(directory=TEMPLATES), name="template-files")

ALLOWED_TYPES = {"image/png", "image/jpeg", "image/webp"}
PARTS = ("body", "pallu", "border", "blouse")
Part = Literal["body", "pallu", "border", "blouse"]


# Bump when the studio needs new API behaviour; the studio warns if the running server is older.
API_VERSION = 5  # 5: AI draping engine, crop and rotate per part


@app.get("/api/health")
def health() -> dict[str, str | int | bool]:
    return {"status": "ok", "version": API_VERSION, "ai": ai_drape.available()}


# --- Sarees ----------------------------------------------------------------


class Crop(BaseModel):
    """Part of the uploaded photo to use, as fractions of its size, then turned clockwise."""

    x: float = Field(0, ge=0, lt=1)
    y: float = Field(0, ge=0, lt=1)
    w: float = Field(1, gt=0.02, le=1)
    h: float = Field(1, gt=0.02, le=1)
    rotate: Literal[0, 90, 180, 270] = 0


class SareeInfo(BaseModel):
    id: str
    mode: Literal["auto", "manual"]
    photo_url: str | None
    swatches: dict[str, str]  # only the parts that exist
    sources: dict[str, str]  # the uploaded photo behind each part
    crops: dict[str, Crop]
    blouse_source: str


def _saree_dir(saree_id: str) -> Path:
    if not saree_id.isalnum():
        raise HTTPException(400, "Invalid saree id")
    d = SAREES / saree_id
    if not (d / "meta.json").exists():
        raise HTTPException(404, "Saree not found")
    return d


def _meta(d: Path) -> dict:
    return json.loads((d / "meta.json").read_text())


def _saree_info(d: Path) -> SareeInfo:
    meta = _meta(d)
    v = meta["version"]
    return SareeInfo(
        id=d.name,
        mode=meta["mode"],
        photo_url=f"/files/sarees/{d.name}/photo.png" if (d / "photo.png").exists() else None,
        swatches={p: f"/files/sarees/{d.name}/{p}.png?v={v}" for p in PARTS if (d / f"{p}.png").exists()},
        sources={p: f"/files/sarees/{d.name}/src_{p}.png?v={v}" for p in PARTS if (d / f"src_{p}.png").exists()},
        crops=meta.get("crops", {}),
        blouse_source=meta["blouse_source"],
    )


def _set_meta(d: Path, **fields) -> None:
    meta = _meta(d)
    meta.update(fields)
    (d / "meta.json").write_text(json.dumps(meta))


def _bump(d: Path, **fields) -> None:
    _set_meta(d, **fields, version=_meta(d)["version"] + 1)


# Clockwise turns, as PIL transposes.
TURNS = {90: Image.Transpose.ROTATE_270, 180: Image.Transpose.ROTATE_180, 270: Image.Transpose.ROTATE_90}


def _source(d: Path, part: str) -> Image.Image:
    """The uploaded photo of a part, with the user's crop and rotation applied."""
    img = Image.open(d / f"src_{part}.png").convert("RGB")
    crop = _meta(d).get("crops", {}).get(part)
    if crop:
        w, h = img.size
        x0, y0 = round(crop["x"] * w), round(crop["y"] * h)
        x1, y1 = min(w, round((crop["x"] + crop["w"]) * w)), min(h, round((crop["y"] + crop["h"]) * h))
        img = img.crop((x0, y0, max(x1, x0 + 8), max(y1, y0 + 8)))
        if crop["rotate"]:
            img = img.transpose(TURNS[crop["rotate"]])
    return img


def _prepare(d: Path, part: str) -> None:
    """Derive the swatch the renderer uses from the (cropped) source."""
    Image.fromarray(prepare_swatch(part, _source(d, part))).save(d / f"{part}.png")


def _write_part(d: Path, part: str, source: Image.Image) -> None:
    """Keep the raw upload (a new photo starts uncropped) and derive its swatch."""
    source.save(d / f"src_{part}.png")
    crops = _meta(d).get("crops", {})
    crops.pop(part, None)
    _set_meta(d, crops=crops)
    _prepare(d, part)


def _refresh_blouse(d: Path, source: str) -> None:
    """Derive the blouse from another part (unless the user uploaded their own)."""
    if source == "custom":
        return
    if not (d / f"src_{source}.png").exists():
        (d / "blouse.png").unlink(missing_ok=True)
        return
    img = _source(d, source)
    if source == "border":
        # A border strip is too thin to dress a blouse; use its colour as a plain fabric.
        colour = np.median(np.asarray(img.convert("RGB")).reshape(-1, 3), axis=0).astype(np.uint8)
        Image.fromarray(np.full((64, 64, 3), colour, np.uint8)).save(d / "blouse.png")
    else:
        Image.fromarray(prepare_swatch("blouse", img)).save(d / "blouse.png")


async def _read_image(file: UploadFile) -> Image.Image:
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Upload a PNG, JPG or WebP image")
    try:
        img, _ = load_as_srgb(await file.read())
    except Exception as exc:
        raise HTTPException(400, "Could not read that image") from exc
    return img


def _new_saree(mode: str) -> Path:
    d = SAREES / uuid.uuid4().hex
    d.mkdir()
    (d / "meta.json").write_text(json.dumps({"mode": mode, "blouse_source": "pallu", "version": 1}))
    return d


@app.post("/api/sarees", response_model=SareeInfo)
async def create_saree(file: UploadFile = File(...)) -> SareeInfo:
    """Auto mode: detect body, pallu and border from one photo of the whole saree."""
    photo = await _read_image(file)
    sw = analyse(photo)
    d = _new_saree("auto")
    photo.save(d / "photo.png")
    for part in ("body", "pallu", "border"):
        _write_part(d, part, Image.fromarray(sw.raw[part]))
    _refresh_blouse(d, "pallu")
    sw.zones.save(d / "zones.png")
    return _saree_info(d)


@app.post("/api/sarees/manual", response_model=SareeInfo)
def create_manual_saree() -> SareeInfo:
    """Manual mode: an empty saree; parts are uploaded one by one."""
    return _saree_info(_new_saree("manual"))


@app.get("/api/sarees/{saree_id}", response_model=SareeInfo)
def get_saree(saree_id: str) -> SareeInfo:
    return _saree_info(_saree_dir(saree_id))


@app.post("/api/sarees/{saree_id}/swap", response_model=SareeInfo)
def swap_body_pallu(saree_id: str) -> SareeInfo:
    """The detector picks the largest zone as body; this fixes it when the pallu dominates the photo."""
    d = _saree_dir(saree_id)
    if not (d / "src_body.png").exists() or not (d / "src_pallu.png").exists():
        raise HTTPException(409, "Both body and pallu are needed to swap them")
    body, pallu = Image.open(d / "src_body.png"), Image.open(d / "src_pallu.png")
    body.load()
    pallu.load()
    pallu.save(d / "src_body.png")
    body.save(d / "src_pallu.png")
    crops = _meta(d).get("crops", {})
    swapped = {"body": crops.get("pallu"), "pallu": crops.get("body")}
    _set_meta(d, crops={**{k: v for k, v in crops.items() if k not in swapped}, **{k: v for k, v in swapped.items() if v}})
    _prepare(d, "body")
    _prepare(d, "pallu")
    _refresh_blouse(d, _meta(d)["blouse_source"])
    _bump(d)
    return _saree_info(d)


class BlouseRequest(BaseModel):
    source: Literal["pallu", "body", "border"]


@app.put("/api/sarees/{saree_id}/blouse", response_model=SareeInfo)
def set_blouse(saree_id: str, req: BlouseRequest) -> SareeInfo:
    d = _saree_dir(saree_id)
    if not (d / f"src_{req.source}.png").exists():
        raise HTTPException(409, f"Add the {req.source} first")
    _refresh_blouse(d, req.source)
    _bump(d, blouse_source=req.source)
    return _saree_info(d)


@app.put("/api/sarees/{saree_id}/swatches/{part}", response_model=SareeInfo)
async def upload_part(saree_id: str, part: Part, file: UploadFile = File(...)) -> SareeInfo:
    """Upload (or replace) one part with a photo of that fabric."""
    d = _saree_dir(saree_id)
    _write_part(d, part, await _read_image(file))
    meta = _meta(d)
    if part == "blouse":
        _bump(d, blouse_source="custom")
    else:
        # Auto mode derives the blouse from another part. In manual mode the blouse slot only
        # ever holds what the user uploaded; a missing blouse is borrowed at render time.
        if meta["mode"] == "auto" and part == meta["blouse_source"]:
            _refresh_blouse(d, meta["blouse_source"])
        _bump(d)
    return _saree_info(d)


@app.put("/api/sarees/{saree_id}/swatches/{part}/crop", response_model=SareeInfo)
def crop_part(saree_id: str, part: Part, crop: Crop) -> SareeInfo:
    """Use only part of the uploaded photo (and turn it), when the automatic cut picks the wrong area."""
    d = _saree_dir(saree_id)
    if not (d / f"src_{part}.png").exists():
        raise HTTPException(409, f"Add the {part} first")
    crop.w, crop.h = min(crop.w, 1 - crop.x), min(crop.h, 1 - crop.y)
    crops = _meta(d).get("crops", {})
    whole = crop.x == 0 and crop.y == 0 and crop.w == 1 and crop.h == 1 and crop.rotate == 0
    if whole:
        crops.pop(part, None)
    else:
        crops[part] = crop.model_dump()
    _set_meta(d, crops=crops)
    _prepare(d, part)
    meta = _meta(d)
    if meta["mode"] == "auto" and part == meta["blouse_source"]:
        _refresh_blouse(d, part)
    _bump(d)
    return _saree_info(d)


# --- Rendering -------------------------------------------------------------


class RenderRequest(BaseModel):
    template_id: str
    bg_hex: str = Field("EFE8DF", pattern=r"^#?[0-9a-fA-F]{6}$")
    brightness: float = Field(1.0, ge=0.6, le=1.4)
    folds: float = Field(1.0, ge=0.0, le=2.0)
    shadow: float = Field(0.5, ge=0.0, le=1.0)
    pattern: float = Field(1.0, ge=0.4, le=2.5)
    # "ai" drapes with Gemini (poses only; the full saree is always composed locally).
    engine: Literal["local", "ai"] = "local"
    regenerate: bool = False  # ai: make a fresh drape instead of reusing the cached one


class RenderResult(BaseModel):
    template_id: str
    url: str
    file: str


FULL_SAREE = "full-saree"  # pseudo pose: the whole saree laid out flat


@app.post("/api/sarees/{saree_id}/render", response_model=RenderResult)
def render_saree(saree_id: str, req: RenderRequest) -> RenderResult:
    d = _saree_dir(saree_id)
    if req.template_id != FULL_SAREE:
        try:
            tdir = template_dir(req.template_id)
        except (ValueError, FileNotFoundError) as exc:
            raise HTTPException(404, "Pose not found") from exc
        if not (tdir / "regions.png").exists() or not (tdir / "matte.png").exists():
            raise HTTPException(409, "This pose has not been prepared yet")

    def part(name: str) -> Image.Image | None:
        p = d / f"{name}.png"
        return Image.open(p) if p.exists() else None

    if part("body") is None:
        raise HTTPException(409, "Add the body fabric first")
    # Missing parts fall back: pallu -> body, blouse -> pallu or body, border -> the photo's own.
    pallu = part("pallu") or Image.fromarray(prepare_swatch("pallu", _source(d, "body")))
    blouse = part("blouse") or Image.fromarray(prepare_swatch("blouse", _source(d, "pallu" if part("pallu") else "body")))
    fabrics = {"body": part("body"), "pallu": pallu, "blouse": blouse, "border": part("border")}

    if req.template_id == FULL_SAREE:
        out = compose_full_saree(fabrics, bg_hex=req.bg_hex.lstrip("#"), pattern=req.pattern)
    elif req.engine == "ai":
        # Gemini sees the photos as uploaded (cropped), which carry more of the real fabric than the swatches.
        photos = {p: _source(d, p) for p in PARTS if (d / f"src_{p}.png").exists()}
        cache = d / "ai" / f"{req.template_id}-v{_meta(d)['version']}"
        try:
            drape, matte = ai_drape.draped(cache, Image.open(tdir / "photo.png"), photos, req.regenerate)
        except ai_drape.AiError as exc:
            raise HTTPException(exc.status, exc.message) from exc
        out = ai_drape.finish(drape, matte, req.bg_hex.lstrip("#"), req.brightness, req.shadow)
    else:
        params = RenderParams(
            bg_hex=req.bg_hex.lstrip("#"),
            brightness=req.brightness,
            folds=req.folds,
            shadow=req.shadow,
            pattern=req.pattern,
        )
        out = render(req.template_id, fabrics, params)
    renders = d / "renders"
    renders.mkdir(exist_ok=True)
    name = f"{req.template_id}-{uuid.uuid4().hex[:8]}.jpg"
    out.save(renders / name, quality=92)
    return RenderResult(template_id=req.template_id, url=f"/files/sarees/{d.name}/renders/{name}", file=name)


@app.get("/api/sarees/{saree_id}/download")
def download_renders(saree_id: str, files: list[str] = Query(...)) -> StreamingResponse:
    d = _saree_dir(saree_id) / "renders"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as zf:
        for name in files:
            p = d / Path(name).name  # strip any path parts
            if p.exists():
                zf.write(p, arcname=f"tryvastra-{name.rsplit('-', 1)[0]}.jpg")
    buf.seek(0)
    headers = {"Content-Disposition": 'attachment; filename="tryvastra-renders.zip"'}
    return StreamingResponse(buf, media_type="application/zip", headers=headers)


# --- Model poses -------------------------------------------------------------


class TemplateInfo(BaseModel):
    id: str
    name: str
    prepared: bool
    regions_source: str | None
    photo_url: str
    regions_url: str | None


def _template_or_404(template_id: str) -> Path:
    try:
        return template_dir(template_id)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(404, "Pose not found") from exc


@app.get("/api/templates", response_model=list[TemplateInfo])
def templates() -> list[TemplateInfo]:
    out = []
    for t in list_templates():
        regions = TEMPLATES / t["id"] / "regions.png"
        version = int(regions.stat().st_mtime) if regions.exists() else 0
        out.append(
            TemplateInfo(
                **t,
                photo_url=f"/template-files/{t['id']}/photo.png",
                # Version query string so the browser refetches after an edit.
                regions_url=f"/template-files/{t['id']}/regions.png?v={version}" if regions.exists() else None,
            )
        )
    return out


@app.put("/api/templates/{template_id}/regions")
async def save_regions(template_id: str, file: UploadFile = File(...)) -> dict[str, str]:
    d = _template_or_404(template_id)
    try:
        painted = Image.open(io.BytesIO(await file.read()))
    except Exception as exc:
        raise HTTPException(400, "Could not read the mask image") from exc
    if painted.size != Image.open(d / "photo.png").size:
        raise HTTPException(422, "Mask size must match the photo")
    # Round-trip through labels so anti-aliased brush edges are snapped to exact region colours.
    labels_to_rgba(rgba_to_labels(painted)).save(d / "regions.png")
    write_meta(d, regions_source="edited")
    return {"status": "saved"}
