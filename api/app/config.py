"""Settings in one place: folders, the API version and what the API accepts."""
from __future__ import annotations

import os
from pathlib import Path

API_ROOT = Path(__file__).resolve().parent.parent

# Everything users upload or generate. TRYVASTRA_STORAGE moves it (the tests use a temporary folder).
STORAGE = Path(os.environ.get("TRYVASTRA_STORAGE") or API_ROOT / "storage")
SAREES = STORAGE / "sarees"

# Model pose photos and their region maps (see templates.py).
TEMPLATES = API_ROOT / "templates"

# Secrets such as GEMINI_API_KEY (see ai_drape.py). Never committed.
ENV_FILE = API_ROOT / ".env"

# Bump when the studio needs new API behaviour; the studio warns if the running server is older.
API_VERSION = 5  # 5: AI draping engine, crop and rotate per part

# The web studio's address, allowed to call the API from the browser.
CORS_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"]

UPLOAD_TYPES = {"image/png", "image/jpeg", "image/webp"}
