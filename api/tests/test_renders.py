"""Draping: the local engine, the full saree, the AI engine (without calling Gemini) and downloads."""
from __future__ import annotations

import io
import json
import urllib.error
import zipfile

import pytest
from PIL import Image

from app import ai_drape
from app.config import SAREES

from .conftest import upload


def render(client, saree_id: str, template_id: str, **look):
    return client.post(f"/api/sarees/{saree_id}/render", json={"template_id": template_id, **look})


def test_render_a_pose(client, saree):
    r = render(client, saree["id"], "pose7-front", bg_hex="F1DEDA", folds=0.5, pattern=1.2)
    assert r.status_code == 200, r.text
    result = r.json()
    assert result["template_id"] == "pose7-front"
    assert result["url"] == f"/files/sarees/{saree['id']}/renders/{result['file']}"
    out = Image.open(SAREES / saree["id"] / "renders" / result["file"])
    assert out.size == Image.open("templates/pose7-front/photo.png").size
    assert out.getpixel((5, 5)) == pytest.approx((241, 222, 218), abs=3)  # the chosen background
    assert client.get(result["url"]).status_code == 200  # served to the browser


def test_render_the_full_saree(client, saree):
    r = render(client, saree["id"], "full-saree")
    assert r.status_code == 200
    w, h = Image.open(SAREES / saree["id"] / "renders" / r.json()["file"]).size
    assert w > 3 * h  # laid out end to end


def test_only_the_body_is_required(client):
    s = client.post("/api/sarees/manual").json()
    assert render(client, s["id"], "pose7-front").status_code == 409
    upload(client, s["id"], "body")
    assert render(client, s["id"], "pose2-walking").status_code == 200  # pallu, blouse and border filled in
    assert render(client, s["id"], "full-saree").status_code == 200


def test_render_rejects_bad_input(client, saree):
    assert render(client, saree["id"], "pose99-nope").status_code == 404
    assert render(client, saree["id"], "pose7-front", bg_hex="red").status_code == 422
    assert render(client, saree["id"], "pose7-front", brightness=3).status_code == 422
    assert render(client, saree["id"], "pose7-front", engine="magic").status_code == 422


def test_download_all_as_zip(client, saree):
    files = [render(client, saree["id"], t).json()["file"] for t in ("pose7-front", "full-saree")]
    r = client.get(f"/api/sarees/{saree['id']}/download", params={"files": files + ["../../meta.json"]})
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    names = zipfile.ZipFile(io.BytesIO(r.content)).namelist()
    assert names == ["tryvastra-pose7-front.jpg", "tryvastra-full-saree.jpg"]  # nothing outside renders/


# --- AI engine: Gemini itself is replaced, so these run offline and free -------------------------


@pytest.fixture
def no_key(monkeypatch):
    monkeypatch.setattr(ai_drape, "_setting", lambda name: "")


@pytest.fixture
def fake_key(monkeypatch):
    monkeypatch.setattr(ai_drape, "_setting", lambda name: "test-key" if name == "GEMINI_API_KEY" else "")


@pytest.fixture
def fake_gemini(monkeypatch, fake_key):
    """Gemini returns the pose photo unchanged; the person cut-out is the whole frame. Counts the calls."""
    calls = []

    def generate(pose, fabrics):
        calls.append(sorted(fabrics))
        return pose.convert("RGB")

    monkeypatch.setattr(ai_drape, "generate", generate)
    monkeypatch.setattr(ai_drape, "compute_matte", lambda photo: Image.new("L", photo.size, 255))
    return calls


def test_ai_without_a_key_says_so(client, saree, no_key):
    assert client.get("/api/health").json()["ai"] is False
    r = render(client, saree["id"], "pose7-front", engine="ai")
    assert r.status_code == 503 and "GEMINI_API_KEY" in r.json()["detail"]


def test_ai_drape_is_generated_once_and_reused(client, saree, fake_gemini):
    assert client.get("/api/health").json()["ai"] is True
    first = render(client, saree["id"], "pose7-front", engine="ai")
    assert first.status_code == 200, first.text
    assert fake_gemini == [["blouse", "body", "border", "pallu"]]  # Gemini sees every uploaded photo

    # A new background reuses the saved drape: no second Gemini call.
    again = render(client, saree["id"], "pose7-front", engine="ai", bg_hex="2B2724")
    assert again.status_code == 200 and len(fake_gemini) == 1

    # "Try again" makes a fresh one.
    render(client, saree["id"], "pose7-front", engine="ai", regenerate=True)
    assert len(fake_gemini) == 2

    # The full saree is always drawn locally.
    assert render(client, saree["id"], "full-saree", engine="ai").status_code == 200
    assert len(fake_gemini) == 2


def test_ai_errors_become_clear_messages(client, saree, fake_key, monkeypatch):
    def refuse(status):
        def urlopen(req, timeout):
            raise urllib.error.HTTPError(req.full_url, status, "error", {}, io.BytesIO(json.dumps({"error": {"message": "API key not valid"}}).encode()))

        return urlopen

    monkeypatch.setattr(ai_drape.urllib.request, "urlopen", refuse(429))
    r = render(client, saree["id"], "pose6-side", engine="ai")
    assert r.status_code == 402 and "billing" in r.json()["detail"]

    monkeypatch.setattr(ai_drape.urllib.request, "urlopen", refuse(400))
    r = render(client, saree["id"], "pose6-side", engine="ai")
    assert r.status_code == 503 and "rejected" in r.json()["detail"]
