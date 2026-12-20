# tryVastra

Every saree, beautifully worn. Upload photos of a saree's body, border, pallu and blouse and see it draped on a model in seven poses, ready for a catalogue.

## Run locally

From this folder (Windows):

```powershell
npm install        # once: installs the root helper
npm run setup      # once: Python venv + API packages, and web packages
npm run dev        # starts API (http://localhost:8000) and web (http://localhost:3000) together
```

Ctrl+C stops both. To run them separately, use `npm run dev:api` and `npm run dev:web` in two terminals.
Set `NEXT_PUBLIC_API_URL` in `web/.env.local` if the API runs elsewhere (see `web/.env.example`).

```powershell
npm test           # API tests (temporary storage, Gemini faked) + web type check and lint
```

## Code map

**Backend (`api/app/`, FastAPI).** Each file has one job:

| File | Job |
|---|---|
| `main.py` | Creates the app: CORS, static files, routes |
| `config.py` | Folders, API version, allowed uploads |
| `routes/` | The HTTP endpoints: `health`, `sarees` (create, upload, crop, swap), `renders` (drape, ZIP), `poses` |
| `schemas.py` | Request and response shapes |
| `storage.py` | Sarees on disk: one folder per saree (layout described at the top of the file) |
| `saree.py` | Fabric photo → clean swatch (cut-out, creases, tiling, pallu orientation) |
| `render.py` | The free local drape engine |
| `ai_drape.py` | The Gemini drape engine |
| `fullsaree.py` | The whole saree laid out flat |
| `templates.py`, `prepare_templates.py` | Model poses: cut-out, regions, one-time preparation |
| `imaging.py` | Reading uploads as sRGB |

Tests live in `api/tests/` (`npm run test:api`).

**Frontend (`web/src/`, Next.js).** Components never call the API directly; they use `services/`.

| Folder | Job |
|---|---|
| `app/` | Routes only; each page renders a feature |
| `config/` | `env.ts` (API address), `features.ts` (switched-off features) |
| `services/` | Every API call: `http.ts` (one fetch wrapper, errors), `sarees`, `renders`, `poses`, `health`, `samples` |
| `types/` | Saree, render and pose types |
| `lib/` | Helpers: error messages, browser storage, image download |
| `hooks/` | Reusable behaviour: `useDebounced`, `useModal` (scroll lock + Esc), `useDismiss` (pop-overs) |
| `components/ui/` | Shared building blocks: `Button`, `SegmentedControl`, `Spinner`, `Alert`, `Overlay`, `Lightbox` |
| `components/layout/` | `SiteHeader`, `SiteFooter` |
| `features/studio/` | The app: `StudioPage`, its hooks (`useSaree`: photos; `useLookbook`: drawing looks; `useServerStatus`) and components |
| `features/autodetect/` | One-photo auto-detect (hidden) |
| `features/poses/` | Pose region editor at `/templates` |

Secrets (the Gemini key) live only in `api/.env`, never in the frontend.

## How it works

The app is one page (http://localhost:3000). It takes photos of the body, border, pallu and blouse, in that order; only the body is required. **Try a sample saree** uploads the four photos in `web/public/sarees/` and drapes them, for demos. **Auto-detect** (one photo of the whole saree) is on hold: the code is kept but hidden behind `AUTO_DETECT` in `web/src/config/features.ts`.

1. **Prepare fabric** (`api/app/saree.py`): every upload has its fabric cut out of the studio background. Body photos are made seamlessly tileable; the pallu is turned so its length runs vertically with the decorated end at the bottom; the blouse is kept as one piece.
2. **Analyse** (auto mode only) (`api/app/saree.py`): the saree is separated from the studio background, its colours are clustered into fabric zones, and the zones are classified as border (thinnest), body (largest) and pallu (best clean area). A clean rectangle is cut from each and trimmed to the motif repeat so it tiles without seams. The blouse defaults to the pallu fabric.
3. **Render** (`api/app/render.py`): each pose has a person cut-out, saree regions and drape guides (`regions.json`: pallu and blouse outlines, the hanging-pallu outline and the sash angle). Pleats get the body fabric upright; the sash across the chest gets it turned to the sash angle; the hanging pallu is fitted between its borders with its decorated end at the tassels; the blouse is placed once. All fabric is bent into the folds and shaded with the original photo's light; the border keeps the photo's zari texture in the new border colour.

**Full saree**: after the seven poses, the lookbook shows the whole saree laid out flat (`template_id="full-saree"`, `api/app/fullsaree.py`): blouse piece, body, borders and pallu with tassels.

This is a local, free method: it looks clean and catalogue-like, but it is not generative AI draping.

**AI drape** (`api/app/ai_drape.py`): with `GEMINI_API_KEY` in `api/.env` (billing must be on; the free tier allows no image generation), the studio shows an **AI drape / Standard** switch and uses AI by default. Gemini dresses each pose photo in the uploaded part photos, once per saree version (cached in `storage/sarees/<id>/ai/`). Background, brightness and floor shadow are applied locally, so they cost nothing. **Try again** makes a fresh drape of one look. If Gemini refuses (no billing, bad key), the studio falls back to the standard drape and says why. Set `GEMINI_IMAGE_MODEL` in `api/.env` to use another model (default `gemini-2.5-flash-image`).

**Adjust**: each uploaded part can be cropped to clean fabric and turned, when the automatic cut picks the wrong area (the original upload is kept).

## Model poses

Each pose lives in `api/templates/<id>/` with `photo.png`, plus `regions.json` (hand-placed pallu and blouse outlines). Prepare them once:

```powershell
npm run prepare:poses                                   # all poses not yet prepared
npm run prepare:poses -- pose3-hand-on-hip --force      # redo one pose (re-runs the cut-out model too)
```

This cuts the model out of the background (BiRefNet, model downloaded on first run), marks the saree and silver borders automatically, then applies the pallu/blouse outlines. Regions can be fine-tuned with the brush at http://localhost:3000/templates.

To add a pose: create `api/templates/pose8-<name>/photo.png`, add a `regions.json` (or paint the regions in the browser), and run the prepare command.

Region colours: pallu `#e11d48`, body `#2563eb`, blouse `#16a34a`, border `#f59e0b`.

## API

- `POST /api/sarees`: one saree photo (auto mode); returns detected swatches
- `POST /api/sarees/manual`: an empty saree for part-by-part uploads
- `GET /api/sarees/{id}`
- `POST /api/sarees/{id}/swap`: swap body and pallu
- `PUT /api/sarees/{id}/blouse`: blouse matches `pallu`, `body` or `border` colour
- `PUT /api/sarees/{id}/swatches/{part}`: upload or replace one part (raw photo kept as `src_<part>.png`)
- `PUT /api/sarees/{id}/swatches/{part}/crop`: use part of that photo (`x`, `y`, `w`, `h` as fractions) turned by `rotate` (0/90/180/270)
- `POST /api/sarees/{id}/render`: pose id (or `full-saree`), `engine` (`local` | `ai`), `regenerate` (ai) and look settings (background, brightness, folds, shadow, motif size)
- `GET /api/sarees/{id}/download?files=...`: ZIP of renders
- `GET /api/templates`, `PUT /api/templates/{id}/regions`: model poses
- `GET /api/health`

## Status

| Area | State |
|---|---|
| Single-page studio at `/` (`/studio` redirects): intro band with live 3-step progress, "Try a sample saree", light theme only (dark mode removed for now) | Done |
| Full laid-out saree view, large viewer with zoom | Done |
| Mannequin figure | Removed (looked unnatural) |
| Part-by-part upload | Done |
| One-photo auto-detect | On hold (hidden; `AUTO_DETECT` flag) |
| 7 poses with curated regions | Done |
| Background, motif size, folds, brightness, shadow; single and ZIP download | Done |
| Crop and turn each part | Done |
| Generative AI draping (Gemini) | Built; switches on with a billed `GEMINI_API_KEY` (not yet tried against a real generation) |
| Accounts, credits | Not started |
