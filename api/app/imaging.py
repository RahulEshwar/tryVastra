"""Image helpers for tryVastra: decoding uploads and colour-profile handling."""
from __future__ import annotations

import io

from PIL import Image, ImageCms, ImageOps

_SRGB = ImageCms.createProfile("sRGB")

MAX_SIDE = 4000  # guard against huge uploads


def load_as_srgb(data: bytes) -> tuple[Image.Image, bool]:
    """Decode an upload and convert it to sRGB.

    Returns (image, converted) where converted is True when an embedded
    non-sRGB profile was applied.
    """
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img)
    converted = False
    icc = img.info.get("icc_profile")
    if icc:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            if ImageCms.getProfileDescription(src).strip().lower() != "srgb iec61966-2.1":
                img = ImageCms.profileToProfile(img.convert("RGB"), src, _SRGB, outputMode="RGB")
                converted = True
        except ImageCms.PyCMSError:
            pass  # unreadable profile: treat as sRGB
    img = img.convert("RGB")
    if max(img.size) > MAX_SIDE:
        img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    return img, converted
