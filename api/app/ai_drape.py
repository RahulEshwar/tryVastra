"""Generative draping with a Google Gemini image model.

Gemini dresses the pose photo in the uploaded saree parts. Each pose is generated once per
saree version and cached; background colour, brightness and floor shadow are then applied
locally (the person is cut out with the same matting model as the poses), so changing the
look never costs another generation.

Needs GEMINI_API_KEY in api/.env with billing on: the free tier allows no image generation.
"""
from __future__ import annotations

import base64
import io
import json
import os
import threading
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

from .render import _floor_shadow, _hex_rgb
from .templates import compute_matte

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
DEFAULT_MODEL = "gemini-2.5-flash-image"
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
TIMEOUT = 180
FABRIC_SIDE = 1024  # longest side of each fabric photo sent to Gemini

PART_NOTES = {
    "body": "the main body fabric of the saree (pleats, skirt and the stretch across the chest)",
    "border": "the border, running along the hem and along both edges of the pallu",
    "pallu": "the pallu, the decorated end that falls over the shoulder, with its design shown fully",
    "blouse": "the blouse fabric",
}

PROMPT = """You are a fashion photo retoucher. Image 1 is a photograph of a model.
Dress her in a traditional Indian saree made from the fabrics in the following images:
{parts}
Drape it in the classic Nivi style: neat front pleats tucked at the waist, the pallu over her left shoulder,
and a fitted short-sleeved blouse. Reproduce each fabric's exact colours, motifs, weave and zari faithfully,
at a natural scale for a real saree, with realistic folds, light and shadow.
Keep her face, skin, hair, jewellery, hands, pose, body shape, camera angle and framing exactly as in image 1.
Use a plain, evenly lit light grey studio background.
Return only the edited photograph."""


class AiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _setting(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name].strip()
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            key, _, value = line.partition("=")
            if key.strip() == name:
                return value.strip().strip('"').strip("'")
    return ""


def available() -> bool:
    return bool(_setting("GEMINI_API_KEY"))


def _inline(img: Image.Image, side: int) -> dict:
    img = img.convert("RGB")
    img.thumbnail((side, side), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=92)
    return {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}}


def _aspect(size: tuple[int, int]) -> str:
    w, h = size
    ratios = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"]
    return min(ratios, key=lambda r: abs(int(r.split(":")[0]) / int(r.split(":")[1]) - w / h))


def generate(pose: Image.Image, fabrics: dict[str, Image.Image]) -> Image.Image:
    """One Gemini call: the pose photo dressed in the given fabric photos."""
    key = _setting("GEMINI_API_KEY")
    if not key:
        raise AiError(503, "AI draping isn't set up: add GEMINI_API_KEY to api/.env.")
    names = [p for p in ("body", "border", "pallu", "blouse") if p in fabrics]
    parts = "\n".join(f"Image {i + 2}: {PART_NOTES[p]}." for i, p in enumerate(names))
    if "blouse" not in fabrics:
        parts += "\nFor the blouse, use a plain colour that matches the border or pallu."
    contents = [{"text": PROMPT.format(parts=parts)}, _inline(pose, max(pose.size))]
    contents += [_inline(fabrics[p], FABRIC_SIDE) for p in names]
    body = {
        "contents": [{"parts": contents}],
        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": _aspect(pose.size)}},
    }
    model = _setting("GEMINI_IMAGE_MODEL") or DEFAULT_MODEL
    req = urllib.request.Request(
        ENDPOINT.format(model=model),
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
            data = json.load(res)
    except urllib.error.HTTPError as exc:
        try:
            detail = json.loads(exc.read() or b"{}").get("error", {}).get("message", "")
        except ValueError:
            detail = ""
        if exc.code == 429:
            raise AiError(402, "AI draping needs billing turned on for your Gemini key (the free tier can't make images).") from exc
        if exc.code in (400, 401, 403) and "key" in detail.lower():
            raise AiError(503, "Gemini rejected the API key in api/.env.") from exc
        raise AiError(502, f"Gemini error ({exc.code}): {detail[:200] or 'no details'}") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise AiError(504, "Couldn't reach Gemini. Check the internet connection and try again.") from exc

    for part in data.get("candidates", [{}])[0].get("content", {}).get("parts", []):
        inline = part.get("inlineData") or part.get("inline_data")
        if inline:
            return Image.open(io.BytesIO(base64.b64decode(inline["data"]))).convert("RGB")
    raise AiError(502, "Gemini didn't return an image for this pose. Try again.")


_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


def _lock(path: Path) -> threading.Lock:
    with _locks_guard:
        return _locks.setdefault(str(path), threading.Lock())


def draped(cache: Path, pose: Image.Image, fabrics: dict[str, Image.Image], regenerate: bool = False) -> tuple[Image.Image, Image.Image]:
    """The AI drape and its person matte, generated once per cache path (one request at a time per path)."""
    photo_path, matte_path = cache.with_suffix(".png"), cache.with_name(cache.stem + "-matte.png")
    with _lock(photo_path):
        if regenerate or not photo_path.exists():
            cache.parent.mkdir(parents=True, exist_ok=True)
            photo = generate(pose, fabrics)
            photo.save(photo_path)
            compute_matte(photo).save(matte_path)
        return Image.open(photo_path).convert("RGB"), Image.open(matte_path).convert("L")


def finish(photo: Image.Image, matte: Image.Image, bg_hex: str, brightness: float, shadow: float) -> Image.Image:
    """Place the AI drape on the chosen background, with brightness and a floor shadow."""
    img = np.asarray(photo).astype(np.float32) / 255
    alpha = np.asarray(matte.resize(photo.size)).astype(np.float32) / 255
    person = np.clip(img * brightness, 0, 1)
    bg = _hex_rgb(bg_hex)[None, None, :] * _floor_shadow(alpha, shadow)[..., None]
    out = person * alpha[..., None] + bg * (1 - alpha[..., None])
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8))
