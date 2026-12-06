# V1: Dateien sind der einzige Speicher, kein Server-Speichern im UI

Raumplaner V1 wird als Open-Source-Tool ohne Anmeldung veröffentlicht. Bereits dem bereits vorhandenen FastAPI-Backend mit JSON-Persistenz hat die V1-Oberfläche keine Server-Persistenz: kein Autosave, kein „Speichern"-Button — der einzige Speicherweg ist Download/Upload von `.raumplan.json`-Dateien. Grund: kein Nutzer-Konto, keine Server-Datenhaltung, minimalste Betriebs- und Datenschutz-Last.

**Considered Options:**
- Backend wie bisher mit Autosave: verwirrt Nutzer („ist das gespeichert?") und verpflichtet zu Backup/Datenschutz, ohne Nutzen für V1.
- Backend komplett löschen: würde V2-Ausbau (Kunden, Projektverwaltung) verdecken.

**Consequences:** Backend-Code und Deploy bleiben im Repo, werden aber in der V1-UI nicht beworben; künftige Projektverwaltung (V2) kann auf dem Backend aufsetzen.