# Raumplaner

Web-basierter 3D-Raumplaner: Wände ziehen, Türen und Maßlinien einzeichnen, Möbel (oder eigene Formen) maßstabsgetreu im Raum platzieren, verschieben, drehen und beschriften. Ohne Anmeldung, ohne Server-Pflicht — Pläne reisen als Datei mit dir.

## Stack

- **Frontend:** React 19 + TypeScript + Vite, 3D via three.js / @react-three/fiber / @react-three/drei, State via Zustand
- **Backend (optional, für V2):** FastAPI (Python) — speichert Planstände als JSON (`backend/data/<name>.json`); die V1-Oberfläche kommt ohne Backend aus

## Start

```bash
cd frontend && npm install && npm run dev   # http://localhost:5173
```

Das Backend ist für die V1-Oberfläche nicht nötig. Wer es trotzdem starten will:

```bash
cd backend && .venv/bin/python main.py    # http://127.0.0.1:8000
```

## Bedienung

| Werkzeug | Bedienung |
|---|---|
| **↖ Auswählen** | Linksklick wählt aus (Eigenschaften-Panel bleibt offen) & per Drag verschieben (10-cm-Raster-Snap). **Gummiband:** Drag auf freiem Boden wählt alles im Rechteck aus. **Shift+Klick** fügt zur Auswahl hinzu. Mehrfachauswahl gemeinsam verschiebbar; **Drehgriff:** blauer Griff dreht die Auswahl — einzeln um den eigenen Mittelpunkt (wie PowerPoint), bei Mehrfachauswahl um den Mittelpunkt aller ausgewählten Objekte; **⟲/⟳ 90°:** Quick-Rotation im Inspektor; `Entf` löscht alles Ausgewählte |
| **▬ Wand** | **Drag** = Wand von Start bis Loslassen; alternativ 1. Klick = Start, 2. Klick = Ende; Länge wird automatisch beschriftet; `ESC` bricht ab. Ausgewählte Wand: Knick per Drag am Segment-Mittenkästchen einfügen (Doppelklick auf Knick-Punkt entfernt), Endpunkte/Länge ziehen, Länge im Inspektor |
| **🚪 Tür** | Klick in Wandnähe (≤ 0,5 m) fügt eine Tür (0,90 m) an der Stelle ein, ausgerichtet an der Wand; abseits von Wänden zwei Klicks = freie Türbreite; Breite/Scharnier/Öffnungsrichtung im Inspektor |
| **↔ Maß** | Zwei Klicks = Maßlinie mit Abstand (Bearbeitungs-Labels) |
| **🪑 Möbel** | Sofa, Tisch, Stuhl, Sessel, Stehlampe, Bett, Schrank — werden mit realen Maßen (m) platziert |
| **✏ Eigene Form** | Umriss per Klicks auf dem Boden zeichnen, „Abschließen", dann Größe/Höhe im Inspektor |

Weitere Bedienelemente:

- **Vogelperspektive** ist Standardansicht; Button „Schrägansicht" wechselt die Kamera (Mit Maus drehen/zoomen/pannen via OrbitControls).
- **Raster-Snap (10 cm)** abschaltbar über die Checkbox in der Toolbar (beim Drehen am Drehgriff: 15°-Raster).
- **Überlappungen:** Gegenstände, die sich gegenseitig überschneiden (SAT-Kollisionstest auf den rotierten Grundriss-Flächen), bekommen **rote Kanten**, sonst schwarze.
- **Beschriftung:** Jedes Möbel und jede Maßlinie lässt sich im Inspektor (rechts oben bei Auswahl) beschriften; Möbel zeigen zusätzlich Breite × Tiefe × Höhe.
- **Datei-Export/Import (ohne Anmeldung, Excalidraw-Style):** „⬇ Datei speichern" lädt den Plan als `<name>.raumplan.json` herunter; „📂 Datei öffnen" (oder Datei aufs Fenster ziehen) lädt eine solche Datei wieder – der Planname wird aus dem Dateinamen übernommen. „🖼 Grundriss-SVG" exportiert die Draufsicht als Bild.

## Maßstab

Alles rechnet in **Metern**: 1 Welteneinheit = 1 m. Wände, Türen und Möbel teilen sich denselben Maßstab — ein 2,00-m-Sofa ist exakt 2 Welteneinheiten breit und wirkt dadurch „wie tatsächlich im Raum platziert".

## Projektstruktur

```
frontend/   Vite-App (React + three.js), inkl. Unit-Tests (Vitest): npm test
backend/    FastAPI-Backend für V2-Planablage (in V1-UI nicht eingebunden)
docs/       ADRs (docs/adr/) und interner Notizen
GLOSSARY.md   Fachbegriffe (Plan, Türblatt, Scharnier, Öffnungsrichtung, …)
```

## English

Raumplaner is a browser-based 3D room planner: draw walls, doors and dimension lines, then place furniture (or your own shapes) to scale. No account needed — plans are exported/imported as plain `.raumplan.json` files. Built with React 19, TypeScript, Vite, three.js and Zustand; an optional FastAPI backend for server-side storage is included for a future version.

## Lizenz

[MIT](LICENSE)