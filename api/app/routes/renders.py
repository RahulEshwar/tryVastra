"""Draping a saree into looks, and downloading them."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from PIL import Image

from .. import ai_drape, storage
from ..fullsaree import compose_full_saree
from ..render import RenderParams, render
from ..schemas import RenderRequest, RenderResult
from .common import pose_or_404, saree_or_404

router = APIRouter(prefix="/api/sarees", tags=["renders"])

FULL_SAREE = "full-saree"  # not a pose: the whole saree laid out flat


@router.post("/{saree_id}/render", response_model=RenderResult)
def render_look(saree_id: str, req: RenderRequest) -> RenderResult:
    """Make one look: a pose (local or AI engine) or the full saree."""
    d = saree_or_404(saree_id)
    if req.template_id != FULL_SAREE:
        pose = pose_or_404(req.template_id)
        if not (pose / "regions.png").exists() or not (pose / "matte.png").exists():
            raise HTTPException(409, "This pose has not been prepared yet")
    if not storage.has_swatch(d, "body"):
        raise HTTPException(409, "Add the body fabric first")
    bg = req.bg_hex.lstrip("#")

    if req.template_id == FULL_SAREE:
        out = compose_full_saree(storage.fabrics(d), bg_hex=bg, pattern=req.pattern)
    elif req.engine == "ai":
        try:
            drape, matte = ai_drape.draped(
                storage.ai_cache(d, req.template_id), Image.open(pose / "photo.png"), storage.source_photos(d), req.regenerate
            )
        except ai_drape.AiError as exc:
            raise HTTPException(exc.status, exc.message) from exc
        out = ai_drape.finish(drape, matte, bg, req.brightness, req.shadow)
    else:
        params = RenderParams(bg_hex=bg, brightness=req.brightness, folds=req.folds, shadow=req.shadow, pattern=req.pattern)
        out = render(req.template_id, storage.fabrics(d), params)

    name = storage.save_render(d, req.template_id, out)
    return RenderResult(template_id=req.template_id, url=storage.url(d, f"renders/{name}"), file=name)


@router.get("/{saree_id}/download")
def download_looks(saree_id: str, files: list[str] = Query(...)) -> StreamingResponse:
    """Several finished looks as one ZIP."""
    buf = storage.zip_renders(saree_or_404(saree_id), files)
    headers = {"Content-Disposition": 'attachment; filename="tryvastra-renders.zip"'}
    return StreamingResponse(buf, media_type="application/zip", headers=headers)
