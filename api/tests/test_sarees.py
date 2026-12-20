"""Creating sarees and uploading, cropping and swapping their parts."""
from __future__ import annotations

from PIL import Image

from app.config import API_VERSION, SAREES

from .conftest import sample, upload


def test_health(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["version"] == API_VERSION
    assert isinstance(body["ai"], bool)


def test_manual_parts_arrive_one_by_one(client):
    s = client.post("/api/sarees/manual").json()
    assert s["mode"] == "manual" and s["swatches"] == {} and s["photo_url"] is None

    s = upload(client, s["id"], "body")
    assert list(s["swatches"]) == ["body"] and list(s["sources"]) == ["body"]

    # The blouse is never filled in for the user in manual mode, even after the pallu arrives.
    s = upload(client, s["id"], "border")
    s = upload(client, s["id"], "pallu")
    assert sorted(s["swatches"]) == ["body", "border", "pallu"]

    s = upload(client, s["id"], "blouse")
    assert sorted(s["swatches"]) == ["blouse", "body", "border", "pallu"]
    assert s["blouse_source"] == "custom"
    assert client.get(f"/api/sarees/{s['id']}").json() == s


def test_swatch_urls_change_when_a_part_changes(client):
    s = client.post("/api/sarees/manual").json()
    first = upload(client, s["id"], "body")["swatches"]["body"]
    second = upload(client, s["id"], "body", "pallu")["swatches"]["body"]
    assert first != second  # the version in the URL makes browsers fetch the new image


def test_bad_requests(client):
    s = client.post("/api/sarees/manual").json()
    r = client.put(f"/api/sarees/{s['id']}/swatches/body", files={"file": ("a.txt", b"hello", "text/plain")})
    assert r.status_code == 415
    r = client.put(f"/api/sarees/{s['id']}/swatches/body", files={"file": ("a.png", b"not an image", "image/png")})
    assert r.status_code == 400
    assert client.put(f"/api/sarees/{s['id']}/swatches/sleeve", files={"file": sample("body")}).status_code == 422
    assert client.get("/api/sarees/does-not-exist").status_code == 400
    assert client.get("/api/sarees/abc123").status_code == 404


def test_crop_and_turn_a_part(client):
    s = client.post("/api/sarees/manual").json()
    sid = s["id"]
    assert client.put(f"/api/sarees/{sid}/swatches/body/crop", json={"rotate": 90}).status_code == 409  # nothing yet

    upload(client, sid, "body")
    before = Image.open(SAREES / sid / "body.png").size
    r = client.put(f"/api/sarees/{sid}/swatches/body/crop", json={"x": 0.1, "y": 0.2, "w": 0.5, "h": 0.3, "rotate": 90})
    assert r.status_code == 200
    assert r.json()["crops"] == {"body": {"x": 0.1, "y": 0.2, "w": 0.5, "h": 0.3, "rotate": 90}}
    assert Image.open(SAREES / sid / "body.png").size != before

    # A box running past the edge is trimmed to the photo.
    r = client.put(f"/api/sarees/{sid}/swatches/body/crop", json={"x": 0.6, "y": 0, "w": 0.9, "h": 1})
    assert r.json()["crops"]["body"]["w"] == 0.4

    # The whole photo, unturned, means no crop.
    r = client.put(f"/api/sarees/{sid}/swatches/body/crop", json={"x": 0, "y": 0, "w": 1, "h": 1, "rotate": 0})
    assert r.json()["crops"] == {}

    assert client.put(f"/api/sarees/{sid}/swatches/body/crop", json={"rotate": 45}).status_code == 422


def test_new_upload_clears_that_parts_crop(client):
    s = client.post("/api/sarees/manual").json()
    upload(client, s["id"], "body")
    client.put(f"/api/sarees/{s['id']}/swatches/body/crop", json={"w": 0.5})
    assert upload(client, s["id"], "body")["crops"] == {}


def test_auto_mode_detects_parts_from_one_photo(client):
    r = client.post("/api/sarees", files={"file": sample("full-saree")})
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["mode"] == "auto" and s["photo_url"]
    assert sorted(s["swatches"]) == ["blouse", "body", "border", "pallu"]  # blouse derived from the pallu
    assert s["blouse_source"] == "pallu"

    r = client.put(f"/api/sarees/{s['id']}/blouse", json={"source": "border"})
    assert r.status_code == 200 and r.json()["blouse_source"] == "border"

    body_before = s["sources"]["body"]
    swapped = client.post(f"/api/sarees/{s['id']}/swap").json()
    assert swapped["sources"]["body"] != body_before
    assert (SAREES / s["id"] / "src_body.png").exists() and (SAREES / s["id"] / "src_pallu.png").exists()


def test_swap_needs_body_and_pallu(client):
    s = client.post("/api/sarees/manual").json()
    upload(client, s["id"], "body")
    assert client.post(f"/api/sarees/{s['id']}/swap").status_code == 409
    assert client.put(f"/api/sarees/{s['id']}/blouse", json={"source": "pallu"}).status_code == 409
