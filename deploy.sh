#!/usr/bin/env bash
# Deploy auf dem Hetzner-VPS (Repo liegt z. B. unter ~/raumplaner).
# Voraussetzung: .env mit SITE_ADDRESS=raumplan.nico-puhlmann.de, DNS-A-Record auf die VPS-IP.
set -euo pipefail
cd "$(dirname "$0")"

git pull
docker compose build
docker compose up -d
docker compose ps
