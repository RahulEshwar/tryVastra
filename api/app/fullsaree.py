"""The whole saree laid out flat, end to end: blouse piece, body, pallu, with borders on both edges.

Proportions follow a standard saree: about 5.5 m of body and pallu plus a 0.8 m blouse piece,
1.15 m wide. The result is scaled to OUT_HEIGHT pixels for that width.
"""
from __future__ import annotations

import cv2
import numpy as np
from PIL import Image

from .render import _hex_rgb
from .saree import _period

OUT_HEIGHT = 560  # pixels for the saree's width (1.15 m)
PX_PER_M = OUT_HEIGHT / 1.15
BLOUSE_M, BODY_M, PALLU_M = 0.8, 4.4, 1.1
BORDER_FRAC = 0.1  # border band height as a share of the saree's width
MOTIF_PER_WIDTH = 6.5  # motif repeats across the saree's width
MARGIN = 60


def _arr(img: Image.Image) -> np.ndarray:
    return np.asarray(img.convert("RGB")).astype(np.float32) / 255


def _tile(fabric: np.ndarray, h: int, w: int, tile_h: float) -> np.ndarray:
    th = max(4, int(round(tile_h)))
    tw = max(4, int(round(fabric.shape[1] * th / fabric.shape[0])))
    tile = cv2.resize(fabric, (tw, th), interpolation=cv2.INTER_AREA if th < fabric.shape[0] else cv2.INTER_CUBIC)
    return np.tile(tile, (h // th + 1, w // tw + 1, 1))[:h, :w]


def _cover(fabric: np.ndarray, h: int, w: int) -> np.ndarray:
    k = max(h / fabric.shape[0], w / fabric.shape[1])
    fh, fw = int(np.ceil(fabric.shape[0] * k)), int(np.ceil(fabric.shape[1] * k))
    scaled = cv2.resize(fabric, (fw, fh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    oy, ox = (fh - h) // 2, (fw - w) // 2
    return scaled[oy : oy + h, ox : ox + w]


def compose_full_saree(fabrics: dict[str, Image.Image | None], bg_hex: str = "EFE8DF", pattern: float = 1.0) -> Image.Image:
    H = OUT_HEIGHT
    blouse_w, body_w, pallu_w = (int(m * PX_PER_M) for m in (BLOUSE_M, BODY_M, PALLU_M))
    W = blouse_w + body_w + pallu_w
    cloth = np.zeros((H, W, 3), np.float32)

    # Body: motif repeat sized to the saree's width.
    body = _arr(fabrics["body"])
    gray = cv2.cvtColor((body * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    period = _period(gray, 0)
    tile_h = (body.shape[0] / period) * (H / MOTIF_PER_WIDTH) * pattern if period else H * 0.35 * pattern
    cloth[:, blouse_w : blouse_w + body_w] = _tile(body, H, body_w, tile_h)

    # Pallu: stored with its length vertical and decorated end at the bottom; lay it along
    # the saree with the decorated end at the far right.
    pallu = np.ascontiguousarray(np.rot90(_arr(fabrics["pallu"]), k=1))
    cloth[:, blouse_w + body_w :] = _cover(pallu, H, pallu_w)

    # Blouse piece at the start, separated by a narrow plain band.
    cloth[:, :blouse_w] = _cover(_arr(fabrics["blouse"]), H, blouse_w)

    # Borders along both edges of the body and pallu (the blouse piece has its own edge).
    bh = int(H * BORDER_FRAC)
    if fabrics.get("border") is not None:
        strip = _arr(fabrics["border"])
        band = _tile(strip, bh, body_w + pallu_w, bh)
    else:
        band = np.full((bh, body_w + pallu_w, 3), (0.78, 0.68, 0.45), np.float32)  # plain zari gold
    cloth[H - bh :, blouse_w:] = band
    cloth[:bh, blouse_w:] = band[::-1]

    # A soft light/shade wave so it reads as cloth laid on a surface, not a flat print.
    xs = np.arange(W, dtype=np.float32)
    wave = 1 + 0.035 * np.sin(xs / W * 2 * np.pi * 7) + 0.02 * np.sin(xs / W * 2 * np.pi * 19 + 1.3)
    cloth *= wave[None, :, None]
    cloth[:, blouse_w - 2 : blouse_w + 2] *= 0.82  # seam between blouse piece and body

    # Tassels beyond the pallu end.
    tassel_len = 34
    canvas_w = W + tassel_len + 2 * MARGIN
    canvas_h = H + 2 * MARGIN
    bg = _hex_rgb(bg_hex)
    out = np.ones((canvas_h, canvas_w, 3), np.float32) * bg
    # Drop shadow under the cloth.
    shadow = np.zeros((canvas_h, canvas_w), np.float32)
    shadow[MARGIN + 10 : MARGIN + H + 14, MARGIN + 6 : MARGIN + W + 6] = 1
    shadow = cv2.GaussianBlur(shadow, (0, 0), 14)
    out *= (1 - 0.28 * shadow)[..., None]
    out[MARGIN : MARGIN + H, MARGIN : MARGIN + W] = np.clip(cloth, 0, 1)
    edge = np.clip(cloth[:, -6:].mean(axis=(0, 1)) * 0.85, 0, 1)
    x0 = MARGIN + W
    for y in range(MARGIN + 8, MARGIN + H - 8, 9):
        cv2.line(out, (x0, y), (x0 + tassel_len - 8, y + 2), edge.tolist(), 2, cv2.LINE_AA)
        cv2.circle(out, (x0 + tassel_len - 6, y + 2), 3, (edge * 0.9).tolist(), -1, cv2.LINE_AA)

    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8))
