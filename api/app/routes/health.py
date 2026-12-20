"""Is the server up, which version is it, and is AI draping set up."""
from __future__ import annotations

from fastapi import APIRouter

from .. import ai_drape
from ..config import API_VERSION

router = APIRouter(tags=["health"])


@router.get("/api/health")
def health() -> dict[str, str | int | bool]:
    return {"status": "ok", "version": API_VERSION, "ai": ai_drape.available()}
