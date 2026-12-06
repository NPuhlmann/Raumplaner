"""Room planner persistence backend.

Stores the plan JSON per project on disk (<data dir>/<name>.json).

Umgebungsvariablen (für Produktion hinter einem Reverse Proxy):
- RAUMPLANER_DATA_DIR   Verzeichnis für die Plan-Dateien (Default: backend/data)
- RAUMPLANER_ORIGINS    Komma-getrennte erlaubte CORS-Origins
                        (Default: lokale Dev-Origins)
- RAUMPLANER_MAX_BODY   Maximale Body-Größe in Bytes für PUT (Default: 1 MiB)
- RAUMPLANER_RATE_PUT   Max. PUT-Requests pro Minute und IP (Default: 30)
- RAUMPLANER_HOST/PORT  Bind-Adresse für `python main.py` (Default: 127.0.0.1:8000)
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

DATA_DIR = Path(os.environ.get("RAUMPLANER_DATA_DIR", Path(__file__).parent / "data"))
MAX_BODY = int(os.environ.get("RAUMPLANER_MAX_BODY", str(1024 * 1024)))
RATE_PUT_PER_MIN = int(os.environ.get("RAUMPLANER_RATE_PUT", "30"))
_DEFAULT_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
ORIGINS = [o.strip() for o in os.environ.get("RAUMPLANER_ORIGINS", "").split(",") if o.strip()] or _DEFAULT_ORIGINS

NAME_RE = re.compile(r"^[\w\-\.]{1,64}$")
PLAN_KEYS = ("walls", "doors", "dimensions", "furniture")

# Serialisiert alle Dateioperationen gegen parallele Requests (Race Conditions)
_FILE_LOCK = threading.Lock()

app = FastAPI(title="Raumplaner API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


class _RateLimitMiddleware(BaseHTTPMiddleware):
    """Einfaches Sliding-Window-Rate-Limiting pro IP für schreibende Requests.

    Reicht für einen einzelnen Container ohne externe Abhängigkeiten; bei
    mehreren Replicas gehört das Limit vor die Instanz (z. B. im Proxy).
    """

    def __init__(self, app, max_per_minute: int) -> None:
        super().__init__(app)
        self.max = max_per_minute
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    async def dispatch(self, request: Request, call_next):
        if request.method == "PUT" and self.max > 0:
            ip = request.client.host if request.client else "unknown"
            now = time.monotonic()
            with self._lock:
                hits = self._hits[ip]
                while hits and now - hits[0] > 60:
                    hits.popleft()
                if len(hits) >= self.max:
                    # HTTPException würde in Middleware nicht in eine Response
                    # umgewandelt (liefe als 500 durch) – daher direkt antworten.
                    return JSONResponse(
                        status_code=429,
                        content={"detail": "Zu viele Schreibzugriffe – bitte kurz warten"},
                    )
                hits.append(now)
        return await call_next(request)


app.add_middleware(_RateLimitMiddleware, max_per_minute=RATE_PUT_PER_MIN)


async def _read_body_capped(request: Request) -> bytes:
    """Liest den Body, bricht aber nach MAX_BODY + 1 Bytes ab."""
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > MAX_BODY:
        raise HTTPException(status_code=413, detail=f"Body zu groß (Limit: {MAX_BODY} Bytes)")
    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_BODY:
            raise HTTPException(status_code=413, detail=f"Body zu groß (Limit: {MAX_BODY} Bytes)")
        chunks.append(chunk)
    return b"".join(chunks)


def _path(name: str) -> Path:
    # Reine Punkte (z. B. '..') sind kein gültiger Projektname
    if not NAME_RE.match(name) or not name.strip("."):
        raise HTTPException(status_code=400, detail="Ungültiger Projektname")
    return DATA_DIR / f"{name}.json"


@app.get("/api/projects")
def list_projects() -> list[str]:
    with _FILE_LOCK:
        DATA_DIR.mkdir(exist_ok=True)
        return sorted(p.stem for p in DATA_DIR.glob("*.json"))


@app.get("/api/plans/{name}")
def get_plan(name: str) -> dict:
    path = _path(name)
    with _FILE_LOCK:
        if not path.exists():
            return {key: [] for key in PLAN_KEYS}
        return json.loads(path.read_text(encoding="utf-8"))


@app.put("/api/plans/{name}")
async def save_plan(name: str, request: Request) -> dict:
    path = _path(name)
    raw = await _read_body_capped(request)
    try:
        plan = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise HTTPException(status_code=400, detail="Ungültiges JSON") from None
    if not isinstance(plan, dict):
        raise HTTPException(status_code=400, detail="Body muss ein JSON-Objekt sein")
    # Minimale Struktur-Validierung: bekannte Keys mit Default [] befüllen
    for key in PLAN_KEYS:
        if key in plan and not isinstance(plan[key], list):
            raise HTTPException(status_code=400, detail=f"'{key}' muss ein Array sein")
        plan.setdefault(key, [])
    payload = json.dumps(plan, ensure_ascii=False, indent=2)
    with _FILE_LOCK:
        DATA_DIR.mkdir(exist_ok=True)
        # Atomares Schreiben: erst in temp-Datei im selben Verzeichnis, dann os.replace
        tmp_path: str | None = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w", dir=DATA_DIR, delete=False, encoding="utf-8"
            ) as tmp:
                tmp_path = tmp.name
                tmp.write(payload)
            os.replace(tmp_path, path)
        except Exception:
            # Im Fehlerfall temp-Datei aufräumen
            if tmp_path is not None:
                try:
                    os.unlink(tmp_path)
                except OSError:
                    pass
            raise
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=os.environ.get("RAUMPLANER_HOST", "127.0.0.1"),
        port=int(os.environ.get("RAUMPLANER_PORT", "8000")),
    )