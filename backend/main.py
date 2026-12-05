"""Room planner persistence backend.

Stores the plan JSON per project on disk (backend/data/<name>.json).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

DATA_DIR = Path(__file__).parent / "data"
NAME_RE = re.compile(r"^[\w\-\.]{1,64}$")

app = FastAPI(title="Raumplaner API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _path(name: str) -> Path:
    if not NAME_RE.match(name):
        raise HTTPException(status_code=400, detail="Ungültiger Projektname")
    return DATA_DIR / f"{name}.json"


@app.get("/api/projects")
def list_projects() -> list[str]:
    DATA_DIR.mkdir(exist_ok=True)
    return sorted(p.stem for p in DATA_DIR.glob("*.json"))


@app.get("/api/plans/{name}")
def get_plan(name: str) -> dict:
    path = _path(name)
    if not path.exists():
        return {"walls": [], "doors": [], "dimensions": [], "furniture": []}
    return json.loads(path.read_text(encoding="utf-8"))


@app.put("/api/plans/{name}")
def save_plan(name: str, plan: dict) -> dict:
    DATA_DIR.mkdir(exist_ok=True)
    _path(name).write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)