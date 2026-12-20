"""Small helpers shared by the routes: turning ids and uploads into folders and images, or HTTP errors."""
from __future__ import annotations

from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image

from .. import storage
from ..config import UPLOAD_TYPES
from ..imaging import load_as_srgb
from ..templates import template_dir


def saree_or_404(saree_id: str) -> Path:
    try:
        d = storage.find_saree(saree_id)
    except ValueError as exc:
        raise HTTPException(400, "Invalid saree id") from exc
    if d is None:
        raise HTTPException(404, "Saree not found")
    return d


def pose_or_404(template_id: str) -> Path:
    try:
        return template_dir(template_id)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(404, "Pose not found") from exc


async def read_upload(file: UploadFile) -> Image.Image:
    """An uploaded photo, converted to sRGB."""
    if file.content_type not in UPLOAD_TYPES:
        raise HTTPException(415, "Upload a PNG, JPG or WebP image")
    try:
        img, _ = load_as_srgb(await file.read())
    except Exception as exc:
        raise HTTPException(400, "Could not read that image") from exc
    return img
