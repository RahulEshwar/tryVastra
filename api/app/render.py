"""Compose saree fabric swatches onto a prepared model template.

Each pose's saree is split into parts that are mapped the way the cloth actually lies:
  body (pleats/skirt)  body fabric, upright
  sash                 the stretch across the chest: body fabric turned to the sash angle
  hanging pallu        the pallu fitted between its edges, decorated end at the bottom
  blouse               blouse fabric, upright
  border               the photo's own zari texture, recoloured
All fabric is bent into the folds and shaded with the original photo's light.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image

from .saree import _period
from .templates import REGIONS, TEMPLATES, list_templates, load_labels, template_dir

# Target size of one motif repeat on the model, as a fraction of image height, and
# fallback tile heights when a swatch has no clear repeat.
MOTIF_REPEAT = 0.075
FALLBACK_TILE = {"body": 0.12}
# Shading per part: the pallu in the photos is sheer (skin shows through), so it is smoothed harder.
SHADE_BLUR = {"body": 3.0, "pallu": 7.0, "blouse": 4.0}
SHADE_GAIN = {"body": 0.55, "pallu": 0.42, "blouse": 0.5}
# Share of the hanging part's length that the pallu (decorated end included) covers.
PALLU_LENGTH = 0.8
# Pixels of displacement per unit of shading gradient when bending fabric into folds.
FOLD_BEND = 140.0


@dataclass
class RenderParams:
    bg_hex: str = "EFE8DF"
    brightness: float = 1.0  # fabric brightness multiplier
    folds: float = 1.0  # strength of the original drape shading and fold bending
    shadow: float = 0.5  # floor shadow under the model, 0..1
    pattern: float = 1.0  # motif size multiplier


def _hex_rgb(value: str) -> np.ndarray:
    value = value.lstrip("#")
    if len(value) != 6:
        raise ValueError("Background must be a 6-digit hex colour")
    return np.array([int(value[i : i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def _shading(lum: np.ndarray, mask: np.ndarray, blur: float, gain: float) -> np.ndarray:
    """Drape shading for one region, normalised so the region's median is 1.

    Grey opening erases small bright features (the old saree's motifs and stripes)
    while keeping the broad folds and shadows.
    """
    med = float(np.median(lum[mask]))
    work = np.where(mask, lum, med).astype(np.float32)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23))
    work = cv2.morphologyEx(work, cv2.MORPH_OPEN, kernel)
    work = cv2.GaussianBlur(work, (0, 0), blur)
    base = float(np.median(work[mask])) or 1e-3
    # The reference saree is dark, so small luminance changes are large ratios.
    # Compress in log space so folds read as folds rather than blotches.
    ratio = np.clip(work / base, 0.05, 4.0)
    return np.exp(gain * np.log(ratio))


def _fold_field(shade: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Displacement that pulls the pattern into the folds (darker = deeper)."""
    s = cv2.GaussianBlur(shade, (0, 0), 5)
    gx = cv2.Sobel(s, cv2.CV_32F, 1, 0, ksize=3) / 8
    gy = cv2.Sobel(s, cv2.CV_32F, 0, 1, ksize=3) / 8
    return gx * FOLD_BEND, gy * FOLD_BEND


def _bend(fill: np.ndarray, field: tuple[np.ndarray, np.ndarray], strength: float) -> np.ndarray:
    if strength <= 0:
        return fill
    h, w = fill.shape[:2]
    xs, ys = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(fill, xs + field[0] * strength, ys + field[1] * strength, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def _tile_height(fabric: np.ndarray, name: str, h: int, pattern: float) -> float:
    """Tile height in output pixels so one motif repeat is ~MOTIF_REPEAT of the image."""
    gray = cv2.cvtColor((fabric * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    period = _period(gray, 0)
    if period:
        return fabric.shape[0] / period * MOTIF_REPEAT * h * pattern
    return FALLBACK_TILE[name] * h * pattern


def _tile(fabric: np.ndarray, h: int, w: int, tile_h: float) -> np.ndarray:
    th = max(4, int(round(tile_h)))
    tw = max(4, int(round(fabric.shape[1] * th / fabric.shape[0])))
    tile = cv2.resize(fabric, (tw, th), interpolation=cv2.INTER_AREA if th < fabric.shape[0] else cv2.INTER_CUBIC)
    reps = (h // th + 1, w // tw + 1, 1)
    return np.tile(tile, reps)[:h, :w]


def _rotated_tile(fabric: np.ndarray, h: int, w: int, tile_h: float, angle: float) -> np.ndarray:
    """Tile, then turn so the fabric's length (swatch x axis) runs along `angle` (degrees, image coords)."""
    if abs(angle) < 0.5:
        return _tile(fabric, h, w, tile_h)
    side = int(np.hypot(h, w)) + 8
    big = _tile(fabric, side, side, tile_h)
    m = cv2.getRotationMatrix2D((side / 2, side / 2), -angle, 1.0)
    m[:, 2] += (w / 2 - side / 2, h / 2 - side / 2)
    return cv2.warpAffine(big, m, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def _sample(img: np.ndarray, map_x: np.ndarray, map_y: np.ndarray) -> np.ndarray:
    """Bilinear lookup of a flat list of points (cv2.remap limits each side to 32767)."""
    n = len(map_x)
    cols = 4096
    rows = -(-n // cols)
    pad = rows * cols - n
    mx = np.pad(map_x.astype(np.float32), (0, pad)).reshape(rows, cols)
    my = np.pad(map_y.astype(np.float32), (0, pad)).reshape(rows, cols)
    out = cv2.remap(img, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return out.reshape(-1, img.shape[2])[:n]


def _hanging_pallu(pallu: np.ndarray, below: np.ndarray, mask: np.ndarray, pattern: float) -> np.ndarray:
    """Fit the pallu (length vertical, decorated end at the bottom) into one hanging part.

    Each row spans the part's left-right extent; the pallu end sits on the part's lowest edge.
    Above the pallu's length the cloth continues as `below` (body fabric, hanging).
    """
    h, w = mask.shape
    out = below.copy()
    ys, xs = np.nonzero(mask)
    if len(ys) == 0:
        return out
    left = np.full(h, w, np.int32)
    right = np.full(h, -1, np.int32)
    np.minimum.at(left, ys, xs)
    np.maximum.at(right, ys, xs)
    bottom = np.full(w, -1, np.int32)
    np.maximum.at(bottom, xs, ys)
    sh, sw = pallu.shape[:2]
    # Scale so the pallu covers most of the hanging length (output px per swatch px);
    # then show as much of its width as fits at that scale (a hanging pallu is gathered).
    k = PALLU_LENGTH * (ys.max() - ys.min() + 1) / sh / pattern
    visible = float(np.clip(np.median(right[ys] - left[ys] + 1) / (k * sw), 0.2, 1.0))
    c0 = sw * (1 - visible) / 2
    span = (right - left + 1).astype(np.float32)
    # Stretch each row to the part's width so the pallu's edges follow the real borders.
    map_x = c0 + (xs - left[ys]) / span[ys] * (visible * sw)
    map_y = (sh - 1) - (bottom[xs] - ys) / k
    inside = map_y >= 0
    sample = _sample(pallu, map_x, np.clip(map_y, 0, sh - 1))
    # Fade from the body fabric into the pallu over ~24 output pixels at the pallu's start.
    fade = np.where(inside, np.clip(map_y * k / 24, 0, 1), 0)[:, None]
    out[ys, xs] = sample * fade + out[ys, xs] * (1 - fade)
    return out


def _single_piece(fabric: np.ndarray, mask: np.ndarray, h: int, w: int) -> np.ndarray:
    """Place one copy of the fabric over the region's bounding box (cover fit, no repeats)."""
    out = np.zeros((h, w, 3), np.float32)
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    bh, bw = y1 - y0, x1 - x0
    k = max(bh / fabric.shape[0], bw / fabric.shape[1])
    fh, fw = int(np.ceil(fabric.shape[0] * k)), int(np.ceil(fabric.shape[1] * k))
    scaled = cv2.resize(fabric, (fw, fh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    oy, ox = (fh - bh) // 2, (fw - bw) // 2
    out[y0:y1, x0:x1] = scaled[oy : oy + bh, ox : ox + bw]
    return out


def _recolour_border(photo_lum: np.ndarray, mask: np.ndarray, colour: np.ndarray) -> np.ndarray:
    """Keep the photo's zari texture and lighting, in the new border colour."""
    med = float(np.median(photo_lum[mask])) or 1e-3
    ratio = np.clip(photo_lum / med, 0.05, 4.0)
    detail = np.exp(0.8 * np.log(ratio))
    return np.clip(colour[None, None, :] * detail[..., None], 0, 1)


def _grow_into_edges(labels: np.ndarray, photo: np.ndarray, alpha: np.ndarray, px: int = 3) -> np.ndarray:
    """Extend regions a few pixels into unlabelled non-skin person pixels, so no rim of the
    old saree survives along outlines."""
    from .templates import _lit_skin

    free = (labels == 0) & (alpha > 0.1) & (_lit_skin((photo * 255).astype(np.uint8)) == 0)
    out = labels.copy()
    for _ in range(px):
        grown = cv2.dilate(out, np.ones((3, 3), np.uint8))
        fill = free & (out == 0) & (grown > 0)
        out[fill] = grown[fill]
    return out


def _floor_shadow(alpha: np.ndarray, strength: float) -> np.ndarray:
    """A soft ellipse under the feet; returns a multiplier for the background."""
    h, w = alpha.shape
    ys, xs = np.nonzero(alpha > 0.5)
    if strength <= 0 or len(ys) == 0:
        return np.ones((h, w), np.float32)
    bottom = ys.max()
    feet = xs[ys > bottom - h * 0.04]
    cx = int((feet.min() + feet.max()) / 2)
    ax = int(max(20, (feet.max() - feet.min()) * 0.75))
    ell = np.zeros((h, w), np.float32)
    cv2.ellipse(ell, (cx, int(bottom) - 4), (ax, max(6, int(h * 0.018))), 0, 0, 360, 1.0, -1)
    ell = cv2.GaussianBlur(ell, (0, 0), 14)
    return 1 - 0.55 * strength * ell


@lru_cache(maxsize=16)
def _pose_data(template_id: str, version: float) -> dict:
    """Everything about a pose that doesn't depend on the saree (cached per regions version)."""
    d = template_dir(template_id)
    photo = np.asarray(Image.open(d / "photo.png").convert("RGB")).astype(np.float32) / 255
    alpha = np.asarray(Image.open(d / "matte.png").convert("L")).astype(np.float32) / 255
    labels = _grow_into_edges(load_labels(d), photo, alpha)
    lum = cv2.cvtColor(photo, cv2.COLOR_RGB2GRAY)
    guides = json.loads((d / "regions.json").read_text()) if (d / "regions.json").exists() else {}

    pallu = labels == REGIONS["pallu"][0]
    hangs = []
    for poly in guides.get("pallu_hang", []):
        m = np.zeros(labels.shape, np.uint8)
        cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
        m = (m > 0) & pallu
        if m.any():
            hangs.append(m)
    hang_all = np.any(hangs, axis=0) if hangs else np.zeros_like(pallu)

    parts = {
        "body": labels == REGIONS["body"][0],
        "sash": pallu & ~hang_all,
        "hang": hang_all,
        "blouse": labels == REGIONS["blouse"][0],
        "border": labels == REGIONS["border"][0],
    }
    regions = {}
    for name, mask in parts.items():
        if not mask.any():
            continue
        entry = {"mask": mask, "weight": cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.8)[..., None]}
        if name != "border":
            key = "pallu" if name in ("sash", "hang") else name
            entry["shade"] = _shading(lum, mask, SHADE_BLUR[key], SHADE_GAIN[key])
            entry["fold"] = _fold_field(entry["shade"])
        regions[name] = entry
    return {
        "photo": photo,
        "alpha": alpha,
        "lum": lum,
        "regions": regions,
        "hangs": hangs,
        "sash_angle": float(guides.get("sash_angle", -70.0)),
    }


def warm_pose_cache() -> None:
    for t in list_templates():
        d = TEMPLATES / t["id"]
        if t["prepared"]:
            _pose_data(t["id"], (d / "regions.png").stat().st_mtime)


def render(template_id: str, fabrics: dict[str, Image.Image | None], params: RenderParams) -> Image.Image:
    """fabrics: body, pallu, blouse, border swatches. Border is used for its colour; None keeps the photo's."""
    d = template_dir(template_id)
    pose = _pose_data(template_id, (d / "regions.png").stat().st_mtime)
    photo, alpha, lum = pose["photo"], pose["alpha"], pose["lum"]
    h, w = alpha.shape

    def arr(img: Image.Image) -> np.ndarray:
        return np.asarray(img.convert("RGB")).astype(np.float32) / 255

    body = arr(fabrics["body"])
    body_tile = _tile_height(body, "body", h, params.pattern)

    comp = photo.copy()
    for name, region in pose["regions"].items():
        if name == "border" and fabrics.get("border") is None:
            continue  # no border uploaded: keep the photo's own zari border
        if name == "border":
            cloth = _recolour_border(lum, region["mask"], np.median(arr(fabrics["border"]).reshape(-1, 3), axis=0))
        else:
            if name == "body":
                fill = _tile(body, h, w, body_tile)
            elif name == "sash":
                fill = _rotated_tile(body, h, w, body_tile, pose["sash_angle"])
            elif name == "hang":
                fill = _rotated_tile(body, h, w, body_tile, 90.0)  # cloth above the pallu end hangs too
                for m in pose["hangs"]:
                    fill = _hanging_pallu(arr(fabrics["pallu"]), fill, m, params.pattern)
            else:  # blouse: one piece of fabric, never repeated
                fill = _single_piece(arr(fabrics["blouse"]), region["mask"], h, w)
            fill = _bend(fill, region["fold"], params.folds)
            shade = np.clip(region["shade"] ** params.folds, 0.25, 1.35)
            cloth = np.clip(fill * shade[..., None], 0, 1)
        cloth = np.clip(cloth * params.brightness, 0, 1)
        weight = region["weight"]
        comp = comp * (1 - weight) + cloth * weight

    bg = _hex_rgb(params.bg_hex)[None, None, :] * _floor_shadow(alpha, params.shadow)[..., None]
    out = comp * alpha[..., None] + bg * (1 - alpha[..., None])
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8))
