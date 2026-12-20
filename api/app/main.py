"""tryVastra API: turn photos of a saree's parts into model images.

Run with `npm run dev:api` from the project root. Where things live:
  routes/      the HTTP endpoints (health, sarees, renders, poses)
  storage.py   sarees on disk
  saree.py     cleaning up fabric photos into swatches
  render.py    the local drape engine;  ai_drape.py  the Gemini engine;  fullsaree.py  the laid-out view
  templates.py the model poses
"""
from __future__ import annotations

import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import CORS_ORIGINS, SAREES, STORAGE, TEMPLATES
from .render import warm_pose_cache
from .routes import routers

SAREES.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Preparing a pose's shading takes a few seconds; do it in the background at startup
    # so the first saree a user drapes renders at full speed.
    threading.Thread(target=warm_pose_cache, daemon=True).start()
    yield


app = FastAPI(title="tryVastra API", version="0.5.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])
for router in routers:
    app.include_router(router)

# Uploaded photos, swatches and finished looks; and the pose photos (for the pose editor).
app.mount("/files", StaticFiles(directory=STORAGE), name="files")
app.mount("/template-files", StaticFiles(directory=TEMPLATES), name="template-files")
