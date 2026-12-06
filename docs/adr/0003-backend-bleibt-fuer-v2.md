# Backend bleibt im Repo, wird aber nicht als Speicher vermarktet

Das FastAPI-Backend (JSON-Persistenz pro Plan) bleibt im Repository und wird in der VM mitausgeliefert, dient V1 aber ausschließlich als technische Reserve, nicht als Nutzer-Feature (siehe ADR-0001). Grund: Geplante V2-Ausbaustufe mit Speichern und Projektverwaltung (auch für Kunden) soll auf dem bestehenden Backend aufsetzen statt es neu zu bauen.

**Consequences:** Ein künftiger Leser sieht Backend + Deploy im Repo, aber keine Persistenz-UI — das ist gewollt, nicht ein vergessener Halbzustand.