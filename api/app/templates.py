"""Model pose templates: photo, person matte and saree region labels.

Each template lives in templates/<id>/ with:
  photo.png    the model photo (RGB)
  matte.png    person alpha (L), from a matting model
  regions.png  RGBA label image; each opaque pixel's colour names a region
  meta.json    {"name": ..., "regions_source": "auto" | "edited"}
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

TEMPLATES = Path(__file__).resolve().parent.parent / "templates"

# Region ids and the colours used to paint them (shared with the web mask editor).
REGIONS = {
    "pallu": (1, (225, 29, 72)),
    "body": (2, (37, 99, 235)),
    "blouse": (3, (22, 163, 74)),
    "border": (4, (245, 158, 11)),
}
_IDS = np.array([0] + [rid for rid, _ in REGIONS.values()], dtype=np.uint8)
_COLOURS = np.array([(0, 0, 0)] + [c for _, c in REGIONS.values()], dtype=np.float32)

_matting_session = None


def template_dir(template_id: str) -> Path:
    if not template_id.replace("-", "").isalnum():
        raise ValueError("Invalid template id")
    d = TEMPLATES / template_id
    if not (d / "photo.png").exists():
        raise FileNotFoundError(template_id)
    return d


def list_templates() -> list[dict]:
    out = []
    for d in sorted(TEMPLATES.iterdir()):
        if not (d / "photo.png").exists():
            continue
        meta = read_meta(d)
        out.append(
            {
                "id": d.name,
                "name": meta.get("name", d.name),
                "prepared": (d / "matte.png").exists() and (d / "regions.png").exists(),
                "regions_source": meta.get("regions_source"),
            }
        )
    return out


def read_meta(d: Path) -> dict:
    p = d / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {}


def write_meta(d: Path, **fields) -> None:
    meta = read_meta(d) | fields
    (d / "meta.json").write_text(json.dumps(meta, indent=2))


def compute_matte(photo: Image.Image) -> Image.Image:
    """Person alpha via BiRefNet (downloads the model on first use, ~1 GB)."""
    global _matting_session
    from rembg import new_session, remove

    if _matting_session is None:
        _matting_session = new_session("birefnet-portrait")
    return remove(photo, session=_matting_session, only_mask=True)


def auto_regions(photo: np.ndarray, matte: np.ndarray) -> np.ndarray:
    """First guess of region ids from colour: cloth -> body, long silver strips -> border.

    Pallu and blouse are the same cloth as the body, so they must be painted by hand.
    Tuned for the dark-green / silver reference saree in the bundled photos.
    """
    hsv = cv2.cvtColor(photo, cv2.COLOR_RGB2HSV)
    h, s, v = (hsv[..., i].astype(np.int16) for i in range(3))
    person = matte > 127
    skin = (h >= 3) & (h <= 24) & (s > 55) & (v > 70)
    green = (h > 35) & (h < 100) & (s > 20) & (v < 150)
    silver = (s < 45) & (v > 95)

    cloth = (person & (green | silver) & ~skin).astype(np.uint8)
    cloth = cv2.morphologyEx(cloth, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    cloth = cv2.morphologyEx(cloth, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    cloth = _keep_large(cloth, min_frac=0.01)
    # Filling holes recovers sheer areas (skin seen through the pallu), but hands and arms
    # resting on the saree are also enclosed; keep clearly lit skin out.
    cloth = _fill_holes(cloth) & person.astype(np.uint8) & (1 - _lit_skin(photo))
    cloth = cv2.morphologyEx(cloth, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))

    border = (silver & (cloth > 0)).astype(np.uint8)
    border = cv2.morphologyEx(border, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    border = _keep_large(border, min_frac=0.0008)

    labels = np.zeros(matte.shape, np.uint8)
    labels[cloth > 0] = REGIONS["body"][0]
    labels[border > 0] = REGIONS["border"][0]
    return labels


def _lit_skin(photo: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(photo, cv2.COLOR_RGB2HSV)
    h, s, v = (hsv[..., i].astype(np.int16) for i in range(3))
    skin = ((h >= 3) & (h <= 24) & (s > 55) & (v > 115)).astype(np.uint8)
    skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    return cv2.dilate(skin, np.ones((5, 5), np.uint8))


def apply_outlines(labels: np.ndarray, photo: np.ndarray, matte: np.ndarray, outlines: dict) -> np.ndarray:
    """Relabel body pixels inside hand-placed outlines (regions.json: {"pallu": [poly], "blouse": [poly]}).

    Borders, skin and background are never relabelled. Inside the pallu outline, unlabelled
    pixels on the person (sheer pallu where skin shows through) also become pallu.
    Blouse is applied last so it wins where outlines overlap at the shoulder.
    """
    labels = labels.copy()
    body = REGIONS["body"][0]
    on_person = (matte > 127) & (_lit_skin(photo) == 0)
    for name in ("pallu", "blouse"):
        inside = np.zeros(labels.shape, np.uint8)
        for poly in outlines.get(name, []):
            cv2.fillPoly(inside, [np.array(poly, np.int32)], 1)
        inside = inside > 0
        if name == "pallu":
            target = inside & ((labels == body) | ((labels == 0) & on_person))
            # Silver inside the pallu: only its long edges are real border. Short stripes and
            # clusters of the old motifs belong to the pallu (the new fabric brings its own design).
            silver = (inside & (labels == REGIONS["border"][0])).astype(np.uint8)
            # Opening wider than a stripe (~5 px) but narrower than a border (~18 px) detaches
            # the old stripes from the edge border they touch.
            silver = cv2.morphologyEx(silver, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
            target |= inside & (labels == REGIONS["border"][0]) & (_keep_long(silver, 0.25 * labels.shape[0]) == 0)
        else:
            target = inside & np.isin(labels, (body, REGIONS["pallu"][0]))
        labels[target] = REGIONS[name][0]
    return labels


def _keep_large(mask: np.ndarray, min_frac: float) -> np.ndarray:
    n, cc, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= min_frac * mask.size
    return keep[cc].astype(np.uint8)


def _keep_long(mask: np.ndarray, min_length: float) -> np.ndarray:
    """Keep connected components whose longest side is at least min_length pixels."""
    n, cc = cv2.connectedComponents(mask, connectivity=8)
    out = np.zeros_like(mask)
    for i in range(1, n):
        comp = (cc == i).astype(np.uint8)
        (_, _), (a, b), _ = cv2.minAreaRect(cv2.findNonZero(comp))
        if max(a, b) >= min_length:
            out |= comp
    return out


def _fill_holes(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    flood = np.pad(mask, 1).copy()
    cv2.floodFill(flood, np.zeros((h + 4, w + 4), np.uint8), (0, 0), 1)
    holes = flood[1:-1, 1:-1] == 0
    return (mask | holes).astype(np.uint8)


def labels_to_rgba(labels: np.ndarray) -> Image.Image:
    rgba = np.zeros((*labels.shape, 4), np.uint8)
    for rid, colour in REGIONS.values():
        rgba[labels == rid] = (*colour, 255)
    return Image.fromarray(rgba, "RGBA")


def rgba_to_labels(img: Image.Image) -> np.ndarray:
    """Map painted colours back to ids (nearest colour; brush anti-aliasing tolerated)."""
    arr = np.asarray(img.convert("RGBA")).astype(np.float32)
    rgb, alpha = arr[..., :3], arr[..., 3]
    dist = ((rgb[..., None, :] - _COLOURS[None, None, 1:, :]) ** 2).sum(-1)
    labels = _IDS[1:][dist.argmin(-1)]
    labels[alpha < 128] = 0
    return labels


def load_labels(d: Path) -> np.ndarray:
    return rgba_to_labels(Image.open(d / "regions.png"))


def prepare(template_id: str, force: bool = False) -> None:
    d = template_dir(template_id)
    photo = Image.open(d / "photo.png").convert("RGB")
    if force or not (d / "matte.png").exists():
        compute_matte(photo).save(d / "matte.png")
    if force or not (d / "regions.png").exists():
        matte = np.asarray(Image.open(d / "matte.png").convert("L"))
        rgb = np.asarray(photo)
        labels = auto_regions(rgb, matte)
        source = "auto"
        if (d / "regions.json").exists():
            labels = apply_outlines(labels, rgb, matte, json.loads((d / "regions.json").read_text()))
            source = "curated"
        labels_to_rgba(labels).save(d / "regions.png")
        write_meta(d, regions_source=source)
