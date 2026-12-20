"""Analyse one saree product photo into fabric swatches: body, pallu, border, blouse.

Pipeline: separate the saree from the (plain) studio background, cluster its colours,
smooth clusters into fabric zones (so motifs belong to the zone they sit on), classify
zones (thin and long -> border; largest remaining -> body; next -> pallu), and cut the
largest clean rectangle from each zone, trimmed to the motif repeat so it tiles seamlessly.
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image

WORK_SIDE = 900  # analysis resolution (long side)


@dataclass
class Swatches:
    body: Image.Image
    pallu: Image.Image
    border: Image.Image
    blouse: Image.Image
    mask: Image.Image  # saree vs background, at original size
    zones: Image.Image  # debug view of detected zones
    raw: dict[str, np.ndarray]  # unprocessed crops of body, pallu, border


def _background_mask(rgb: np.ndarray) -> np.ndarray:
    """True where the pixel is saree, assuming a plain light studio background."""
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    edge = np.concatenate([lab[:8].reshape(-1, 3), lab[-8:].reshape(-1, 3), lab[:, :8].reshape(-1, 3), lab[:, -8:].reshape(-1, 3)])
    # A studio background is light and neutral. If the edges are mostly fabric, the
    # saree fills the frame (e.g. a flat lay) and there is no background to remove.
    chroma = np.hypot(edge[:, 1] - 128, edge[:, 2] - 128)
    neutral = edge[(edge[:, 0] > 150) & (chroma < 12)]
    if len(neutral) < 0.4 * len(edge):
        return np.ones((h, w), bool)
    bg = np.median(neutral, axis=0)
    # Background shading varies (gradients, floor shadows), so compare chroma strongly, lightness loosely.
    d = np.sqrt(((lab[..., 0] - bg[0]) * 0.5) ** 2 + (lab[..., 1] - bg[1]) ** 2 + (lab[..., 2] - bg[2]) ** 2)
    fg = (d > 14).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    n, cc, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= 0.02 * h * w
    return keep[cc]


def _zones(rgb: np.ndarray, fg: np.ndarray, k: int = 5) -> tuple[np.ndarray, np.ndarray]:
    """Cluster saree colours, then mode-filter so small motifs merge into their ground."""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    pts = lab[fg]
    sample = pts[np.random.default_rng(0).choice(len(pts), min(len(pts), 40000), replace=False)]
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    _, _, centres = cv2.kmeans(sample, k, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    dist = ((lab[..., None, :] - centres[None, None]) ** 2).sum(-1)
    labels = dist.argmin(-1)
    win = max(15, int(max(rgb.shape[:2]) * 0.045)) | 1
    votes = np.stack([cv2.boxFilter(((labels == i) & fg).astype(np.float32), -1, (win, win)) for i in range(k)], -1)
    zones = votes.argmax(-1)
    zones[~fg] = -1
    return zones, centres


def _largest_rect(mask: np.ndarray) -> tuple[int, int, int, int]:
    """Largest axis-aligned rectangle of True cells: (y, x, h, w). Histogram-stack method."""
    h, w = mask.shape
    heights = np.zeros(w, np.int32)
    best = (0, 0, 0, 0, 0)
    for y in range(h):
        heights = np.where(mask[y], heights + 1, 0)
        stack: list[int] = []
        for x in range(w + 1):
            cur = heights[x] if x < w else 0
            while stack and heights[stack[-1]] >= cur:
                top = stack.pop()
                height = heights[top]
                left = stack[-1] + 1 if stack else 0
                area = height * (x - left)
                if area > best[0]:
                    best = (area, y - height + 1, left, height, x - left)
            stack.append(x)
    return best[1:]


def _period(gray: np.ndarray, axis: int) -> int | None:
    """Dominant repeat length along an axis from the autocorrelation, if clear."""
    prof = gray - gray.mean()
    n = prof.shape[axis]
    f = np.fft.rfft(prof, n=2 * n, axis=axis)
    ac = np.fft.irfft(f * np.conj(f), axis=axis)
    ac = ac.mean(axis=1 - axis)[: n // 2]
    if ac[0] <= 0:
        return None
    ac = ac / ac[0]
    lo = max(4, n // 40)
    for i in range(lo, len(ac) - 1):
        if ac[i] > 0.25 and ac[i] >= ac[i - 1] and ac[i] >= ac[i + 1]:
            return i
    return None


def flatten_lighting(swatch: np.ndarray, divisor: float = 9) -> np.ndarray:
    """Remove large-scale shading (folds, vignetting) from a swatch, keeping motifs."""
    img = swatch.astype(np.float32)
    lum = cv2.cvtColor(swatch, cv2.COLOR_RGB2GRAY).astype(np.float32) + 1
    # Small enough to lift creases and folds out of close-ups, large enough to keep motifs.
    sigma = max(8.0, min(swatch.shape[:2]) / divisor)
    low = cv2.GaussianBlur(lum, (0, 0), sigma)
    gain = np.clip(np.median(lum) / low, 0.5, 2.0)
    return np.clip(img * gain[..., None], 0, 255).astype(np.uint8)


def even_ground(img: np.ndarray, sigma: float = 14) -> np.ndarray:
    """Even out panel-to-panel lighting (folded fabric) using only the plain ground.

    Motifs are excluded from the light estimate (normalised convolution over ground pixels),
    so a fine sigma can follow the light steps at folds without washing out the motifs.
    """
    lum = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32) + 1
    med = float(np.median(lum))
    ground = ((lum > med * 0.6) & (lum < med * 1.15)).astype(np.float32)
    num = cv2.GaussianBlur(lum * ground, (0, 0), sigma)
    den = cv2.GaussianBlur(ground, (0, 0), sigma)
    light = num / np.maximum(den, 1e-3)
    # Where there's hardly any ground nearby (inside a big motif), fall back to a wider estimate.
    wide = cv2.GaussianBlur(lum * ground, (0, 0), sigma * 4) / np.maximum(cv2.GaussianBlur(ground, (0, 0), sigma * 4), 1e-3)
    light = np.where(den > 0.15, light, wide)
    gain = np.clip(med / np.maximum(light, 1), 0.6, 1.8)
    return np.clip(img.astype(np.float32) * gain[..., None], 0, 255).astype(np.uint8)


def remove_creases(img: np.ndarray, length: int = 13) -> np.ndarray:
    """Lift thin dark fold lines out of a fabric photo.

    A closing along each axis fills dark lines narrower than `length`. Only ground-coloured
    pixels are corrected (the filled value stays near the ground's brightness), so the gaps
    inside bright motifs aren't smeared.
    """
    lum = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32) + 1
    close_h = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, np.ones((1, length), np.uint8))
    close_v = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, np.ones((length, 1), np.uint8))
    filled = np.maximum(close_h, close_v)
    ground = float(np.median(lum))
    gain = np.where(filled < ground * 1.2, np.clip(filled / lum, 1.0, 1.8), 1.0).astype(np.float32)
    gain = cv2.GaussianBlur(gain, (0, 0), 1.2)
    return np.clip(img.astype(np.float32) * gain[..., None], 0, 255).astype(np.uint8)


def make_tileable(swatch: np.ndarray) -> np.ndarray:
    """Trim to whole motif repeats so edges meet; otherwise cross-blend a half-offset copy."""
    gray = cv2.cvtColor(swatch, cv2.COLOR_RGB2GRAY).astype(np.float32)
    h, w = gray.shape
    py, px = _period(gray, 0), _period(gray, 1)
    if py and px:
        th, tw = (h // py) * py, (w // px) * px
        if th >= py and tw >= px:
            return swatch[:th, :tw]
    # The rolled copy wraps continuously at the borders; fade to it near the edges.
    rolled = np.roll(swatch, (h // 2, w // 2), axis=(0, 1)).astype(np.float32)
    wy = np.minimum(np.arange(h), np.arange(h)[::-1]) / (h / 2)
    wx = np.minimum(np.arange(w), np.arange(w)[::-1]) / (w / 2)
    wgt = np.clip(np.minimum(wy[:, None], wx[None, :]) * 2.5, 0, 1)[..., None]
    return (swatch * wgt + rolled * (1 - wgt)).astype(np.uint8)


def _zone_shape(mask: np.ndarray) -> float:
    """Thinness: mean distance-to-edge relative to sqrt(area). Low for long thin strips."""
    area = mask.sum()
    if area == 0:
        return 1.0
    dist = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    return float(dist[mask].mean() / np.sqrt(area))


def _cut(rgb: np.ndarray, mask: np.ndarray, scale: float, margin: int = 3) -> np.ndarray | None:
    small = cv2.resize(mask.astype(np.uint8), None, fx=0.25, fy=0.25, interpolation=cv2.INTER_NEAREST) > 0
    small = cv2.erode(small.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=margin) > 0
    y, x, h, w = _largest_rect(small)
    if h < 4 or w < 4:
        return None
    k = 4 / scale
    y0, x0, y1, x1 = (int(v * k) for v in (y, x, y + h, x + w))
    return rgb[y0:y1, x0:x1]


def extract_fabric(photo: Image.Image) -> np.ndarray:
    """Cut the largest clean piece of fabric out of a close-up (drops studio background)."""
    full = np.asarray(photo.convert("RGB"))
    scale = min(1.0, WORK_SIDE / max(full.shape[:2]))
    rgb = cv2.resize(full, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else full
    fg = _background_mask(rgb)
    if fg.all():
        return full
    cut = _cut(full, fg, scale, margin=2)
    return cut if cut is not None and min(cut.shape[:2]) >= 32 else full


def orient_pallu(img: np.ndarray) -> np.ndarray:
    """Rotate a pallu so the saree's length runs vertically with the decorated end at the bottom.

    The decorated end (zari bands) runs across the fabric, so detail varies most along the
    length; the busier end is the pallu end.
    """
    g = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32)
    e = np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0)) + np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1))
    col = cv2.GaussianBlur(e.mean(0)[None], (0, 0), max(2, img.shape[1] / 40))[0]
    row = cv2.GaussianBlur(e.mean(1)[None], (0, 0), max(2, img.shape[0] / 40))[0]
    spread = lambda p: p.std() / (p.mean() + 1e-6)  # noqa: E731
    third = lambda p: (p[: len(p) // 3].mean(), p[-len(p) // 3 :].mean())  # noqa: E731
    if spread(col) >= spread(row):
        start, end = third(col)  # length runs left-right
        return np.ascontiguousarray(np.rot90(img, k=-1 if end >= start else 1))
    start, end = third(row)
    return img if end >= start else np.ascontiguousarray(img[::-1, ::-1])


def border_strip(img: np.ndarray, band: float = 0.3) -> np.ndarray:
    """Turn a border close-up into a horizontal strip of its zari band.

    Across a border the pattern changes a lot (plain ground, zari band, edge); along it,
    it repeats. Rotate so the border runs horizontally, then keep the busiest band of rows.
    """
    g = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32)
    e = np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0)) + np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1))
    row, col = e.mean(1), e.mean(0)
    spread = lambda p: p.std() / (p.mean() + 1e-6)  # noqa: E731
    if spread(col) > spread(row):  # border runs vertically
        img, e = np.ascontiguousarray(np.rot90(img)), np.ascontiguousarray(np.rot90(e))
    prof = e.mean(1)
    h = img.shape[0]
    bh = max(8, int(h * band))
    sums = np.convolve(prof, np.ones(bh), mode="valid")
    y = int(sums.argmax())
    strip = flatten_lighting(img[y : y + bh], divisor=3)
    # Repeat seamlessly along the length: trim to the zari's repeat, else cross-fade the ends.
    gray = cv2.cvtColor(strip, cv2.COLOR_RGB2GRAY).astype(np.float32)
    px = _period(gray, 1)
    if px and strip.shape[1] // px >= 1:
        return strip[:, : (strip.shape[1] // px) * px]
    w = strip.shape[1]
    f = max(4, w // 6)
    ramp = np.linspace(0, 1, f, dtype=np.float32)[None, :, None]
    out = strip[:, : w - f].astype(np.float32)
    out[:, :f] = strip[:, :f] * ramp + strip[:, w - f :] * (1 - ramp)
    return out.astype(np.uint8)


def prepare_swatch(part: str, photo: Image.Image) -> np.ndarray:
    """Turn an uploaded photo of one part into the swatch the renderer expects."""
    fabric = extract_fabric(photo)
    if part == "pallu":
        return orient_pallu(flatten_lighting(fabric))
    if part == "border":
        return border_strip(fabric)
    if part == "blouse":
        return flatten_lighting(fabric)  # placed once on the model, so no tiling
    # Body repeats many times, so fold lines and uneven light must go.
    return make_tileable(even_ground(remove_creases(fabric)))


def analyse(photo: Image.Image) -> Swatches:
    full = np.asarray(photo.convert("RGB"))
    scale = min(1.0, WORK_SIDE / max(full.shape[:2]))
    rgb = cv2.resize(full, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else full.copy()
    fg = _background_mask(rgb)
    zones, centres = _zones(rgb, fg)

    stats = []
    for i in range(len(centres)):
        m = zones == i
        if m.sum() < 0.01 * fg.sum():
            continue
        stats.append({"id": i, "area": int(m.sum()), "thin": _zone_shape(m), "L": float(centres[i][0])})

    for s in stats:
        s["cut"] = _cut(full, zones == s["id"], scale)
        ch, cw = s["cut"].shape[:2] if s["cut"] is not None else (0, 0)
        # Usable swatch: big and not a sliver.
        s["usable"] = ch * cw * min(1.0, (min(ch, cw) / max(ch, cw, 1)) / 0.35)

    # Border: the thinnest substantial zone. Body: largest of the rest.
    # Pallu: the remaining zone offering the best clean rectangle (zone area misleads
    # when a pallu splits into a plain ground and a zari-heavy part).
    by_thin = sorted(stats, key=lambda s: s["thin"])
    border = by_thin[0] if len(stats) >= 3 and by_thin[0]["thin"] < 0.12 else None
    rest = sorted([s for s in stats if s is not border], key=lambda s: -s["area"])
    body = rest[0]
    others = sorted(rest[1:], key=lambda s: -s["usable"])
    pallu = others[0] if others else body

    def swatch(zone: dict) -> np.ndarray:
        cut = zone["cut"]
        if cut is None or min(cut.shape[:2]) < 8:
            rgb_c = cv2.cvtColor(np.uint8([[centres[zone["id"]]]]), cv2.COLOR_LAB2RGB)[0, 0]
            cut = np.full((32, 32, 3), rgb_c, np.uint8)
        return cut

    raw = {"body": swatch(body), "pallu": swatch(pallu)}
    body_sw = make_tileable(flatten_lighting(raw["body"]))
    pallu_flat = flatten_lighting(raw["pallu"])
    pallu_sw = orient_pallu(pallu_flat)
    if border:
        border_sw = swatch(border)
    else:
        border_sw = np.full((16, 64, 3), (200, 200, 200), np.uint8)
    raw["border"] = border_sw
    if border_sw.shape[0] > border_sw.shape[1]:
        border_sw = np.ascontiguousarray(np.rot90(border_sw))

    palette = np.array([[0, 0, 0], [70, 110, 220], [225, 40, 80], [245, 170, 20], [120, 120, 120], [30, 160, 90]], np.uint8)
    view = rgb.copy()
    for s, col in ((body, 1), (pallu, 2), (border, 3)):
        if s:
            m = zones == s["id"]
            view[m] = (0.45 * view[m] + 0.55 * palette[col]).astype(np.uint8)
    view[~fg] = (view[~fg] * 0.35).astype(np.uint8)

    mask_full = cv2.resize(fg.astype(np.uint8) * 255, (full.shape[1], full.shape[0]), interpolation=cv2.INTER_NEAREST)
    return Swatches(
        body=Image.fromarray(body_sw),
        pallu=Image.fromarray(pallu_sw),
        border=Image.fromarray(border_sw),
        blouse=Image.fromarray(pallu_flat),  # blouses usually match the pallu; user can swap
        mask=Image.fromarray(mask_full),
        zones=Image.fromarray(view),
        raw=raw,
    )
