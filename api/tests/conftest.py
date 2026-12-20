"""Shared test setup. Uploads and renders go to a temporary folder, never to api/storage."""
from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path

import pytest

_STORAGE = tempfile.mkdtemp(prefix="tryvastra-test-")
os.environ["TRYVASTRA_STORAGE"] = _STORAGE  # must be set before the app is imported

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

# A real saree's four parts, the same photos the studio's "Try a sample saree" uses.
SAMPLES = Path(__file__).resolve().parents[2] / "web" / "public" / "sarees"


@pytest.fixture(scope="session")
def client() -> TestClient:
    yield TestClient(app)
    shutil.rmtree(_STORAGE, ignore_errors=True)


def sample(name: str) -> tuple[str, bytes, str]:
    """An upload tuple for one of the sample photos."""
    return (f"{name}.jpg", (SAMPLES / f"{name}.jpg").read_bytes(), "image/jpeg")


def upload(client: TestClient, saree_id: str, part: str, photo: str | None = None) -> dict:
    r = client.put(f"/api/sarees/{saree_id}/swatches/{part}", files={"file": sample(photo or part)})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture
def saree(client: TestClient) -> dict:
    """A manual saree with all four parts uploaded."""
    s = client.post("/api/sarees/manual").json()
    for part in ("body", "border", "pallu", "blouse"):
        s = upload(client, s["id"], part)
    return s
