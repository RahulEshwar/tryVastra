"""The shapes of API requests and responses."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class Crop(BaseModel):
    """Area of the uploaded photo to use, as fractions of its size, then turned clockwise."""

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


class BlouseRequest(BaseModel):
    source: Literal["pallu", "body", "border"]


class RenderRequest(BaseModel):
    template_id: str  # a pose id, or "full-saree"
    bg_hex: str = Field("EFE8DF", pattern=r"^#?[0-9a-fA-F]{6}$")
    brightness: float = Field(1.0, ge=0.6, le=1.4)
    folds: float = Field(1.0, ge=0.0, le=2.0)
    shadow: float = Field(0.5, ge=0.0, le=1.0)
    pattern: float = Field(1.0, ge=0.4, le=2.5)
    # "ai" drapes with Gemini (poses only; the full saree is always composed locally).
    engine: Literal["local", "ai"] = "local"
    regenerate: bool = False  # ai: make a fresh drape instead of reusing the saved one


class RenderResult(BaseModel):
    template_id: str
    url: str
    file: str


class TemplateInfo(BaseModel):
    id: str
    name: str
    prepared: bool
    regions_source: str | None
    photo_url: str
    regions_url: str | None
