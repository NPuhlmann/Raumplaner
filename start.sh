#!/usr/bin/env bash
# Startet Backend (FastAPI) und Frontend (Vite) nebeneinander.
set -e
cd "$(dirname "$0")"

trap 'kill 0' EXIT

(cd backend && .venv/bin/python main.py) &
(cd frontend && npm run dev) &

echo "Backend:  http://127.0.0.1:8000"
echo "Frontend: http://localhost:5173"
wait