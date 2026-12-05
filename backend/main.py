"""Room planner persistence backend.

Stores the plan JSON per project on disk (backend/data/<name>.json).
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

DATA_DIR = Path(__file__).parent / "data"
NAME_RE = re.compile(r"^[\w\-\.]{1,64}$")
PLAN_KEYS = ("walls", "doors", "dimensions", "furniture")

# Serialisiert alle Dateioperationen gegen parallele Requests (Race Conditions)
_FILE_LOCK = threading.Lock()

app = FastAPI(title="Raumplaner API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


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
def save_plan(name: str, plan: dict) -> dict:
    path = _path(name)
    # Minimale Struktur-Validierung: bekannte Keys mit Default [] befüllen
    for key in PLAN_KEYS:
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

    uvicorn.run(app, host="127.0.0.1", port=8000)