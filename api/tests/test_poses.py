"""Model poses: listing them and saving painted regions."""
from __future__ import annotations

import io

from PIL import Image


def test_list_poses(client):
    poses = client.get("/api/templates").json()
    assert len(poses) == 7 and all(p["prepared"] for p in poses)
    front = next(p for p in poses if p["id"] == "pose7-front")
    assert front["name"] == "Front"
    assert front["photo_url"] == "/template-files/pose7-front/photo.png"
    assert front["regions_url"].startswith("/template-files/pose7-front/regions.png?v=")
    assert client.get(front["photo_url"]).status_code == 200


def test_save_regions_validates_the_mask(client):
    def png(size) -> bytes:
        buf = io.BytesIO()
        Image.new("RGBA", size).save(buf, "PNG")
        return buf.getvalue()

    r = client.put("/api/templates/pose7-front/regions", files={"file": ("m.png", png((10, 10)), "image/png")})
    assert r.status_code == 422  # must match the photo's size
    r = client.put("/api/templates/pose7-front/regions", files={"file": ("m.png", b"nope", "image/png")})
    assert r.status_code == 400
    r = client.put("/api/templates/nope/regions", files={"file": ("m.png", png((10, 10)), "image/png")})
    assert r.status_code == 404
