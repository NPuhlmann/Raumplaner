# Raumplaner

Web-basierter 3D-Raumplaner: Wände ziehen, Türen und Maßlinien einzeichnen, Möbel (oder eigene Formen) maßstabsgetreu im Raum platzieren, verschieben und beschriften.

## Stack

- **Frontend:** React 19 + TypeScript + Vite, 3D via three.js / @react-three/fiber / @react-three/drei, State via Zustand
- **Backend:** FastAPI (Python) — speichert Planstände als JSON pro Projekt (`backend/data/<name>.json`)

## Start

```bash
./start.sh
```

oder manuell:

```bash
# Backend
cd backend && .venv/bin/python main.py    # http://127.0.0.1:8000

# Frontend
cd frontend && npm run dev                # http://localhost:5173
```

## Bedienung

| Werkzeug | Bedienung |
|---|---|
| **↖ Auswählen** | Gegenstände anklicken & per Drag verschieben (10-cm-Raster-Snap), Wände/Türen/Maße auswählen, `Entf` löscht |
| **▬ Wand** | 1. Klick = Wandstart, 2. Klick = Wandende; Länge wird automatisch beschriftet; `ESC` bricht ab |
| **🚪 Tür** | In Wandnähe (≤ 0,5 m) klicken — Tür mit Öffnung + Schlaglinie; Breite im Inspektor änderbar |
| **↔ Maß** | Zwei Klicks = Maßlinie mit Abstand (Bearbeitungs-Labels) |
| **🪑 Möbel** | Sofa, Tisch, Stuhl, Sessel, Stehlampe, Bett, Schrank — werden mit realen Maßen (m) platziert |
| **✏ Eigene Form** | Umriss per Klicks auf dem Boden zeichnen, „Abschließen", dann Größe/Höhe im Inspektor |

Weitere Bedienelemente:

- **Vogelperspektive** ist Standardansicht; Button „Schrägansicht" wechselt die Kamera (Mit Maus drehen/zoomen/pannen via OrbitControls).
- **Raster-Snap (10 cm)** abschaltest über die Checkbox in der Toolbar.
- **Überlappungen:** Gegenstände, die sich gegenseitig überschneiden (SAT-Kollisionstest auf den rotierten Grundriss-Flächen), bekommen **rote Kanten**, sonst schwarze.
- **Beschriftung:** Jedes Möbel und jede Maßlinie lässt sich im Inspektor (rechts oben bei Auswahl) beschriften; Möbel zeigen zusätzlich Breite × Tiefe × Höhe.
- **Speichern:** Autosave alle 10 s + Button „💾 Speichern"; Projektname im Header frei wählbar.

## Maßstab

Alles rechnet in **Metern**: 1 Welteneinheit = 1 m. Wände, Türen und Möbel teilen sich denselben Maßstab — ein 2,00-m-Sofa ist exakt 2 Welteneinheiten breit und wirkt dadurch „wie tatsächlich im Raum platziert".

## API

- `GET /api/projects` — Liste gespeicherter Projekte
- `GET /api/plans/{name}` — Plan laden (leer, falls nicht vorhanden)
- `PUT /api/plans/{name}` — Plan speichern (Body = Plan-JSON)