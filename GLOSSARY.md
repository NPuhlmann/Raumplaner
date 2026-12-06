# Raumplaner

Web-basierter 3D-Raumplaner im Stil von Excalidraw: Wände, Türen, Möbel und Maßlinien maßstabsgetreu planen; Räume als Datei exportieren und wieder importieren.

## Language

**Plan**:
Das vollständige Planungsergebnis aus Wänden, Türen, Möbeln, Maßlinien und Beschriftungen — die einzige Einheit, die exportiert, importiert und angezeigt wird.
_Avoid_: Projekt, Raum, Dokument

**Raumplan-Datei**:
Die Download-/Upload-Datei eines Plans (`.raumplan.json`) — in V1 der einzige Speicherweg; Server speichern nichts.
_Avoid_: Projektdatei, Savegame

**Türblatt**:
Der bewegliche Teil einer Tür; wird in der 3D-Ansicht stets im 90°-geöffneten Zustand mit Schwenkbogen dargestellt.
_Avoid_: Türelement, Türflügel-Modell

**Scharnier**:
Die Befestigungskante eines Türblatts an einer Seite des Türsegments (Startseite oder Endseite).
_Avoid_: Angelseite, Band

**Öffnungsrichtung**:
Welche Seite einer Tür der Besucher beim Betreten sieht, bzw. in welche Richtung das Türblatt aufschwingt (links/rechts) — unabhängig vom Scharnier.
_Avoid_: Drehrichtung, Tür-Flip

**Pivot (Drehzentrum)**:
Der Punkt, um den eine Mehrfachauswahl starr rotiert; bei der Mehrfachauswahl der Schwerpunkt der ausgewählten Objekte.
_Avoid_: Ankerpunkt, Ursprung

**Mehrfachauswahl**:
Mehrere gleichzeitig markierte Objekte, die als Starrverbund verschoben und um ihren Pivot rotiert werden; die relativen Abstände zueinander bleiben dabei erhalten.
_Avoid_: Gruppe, Cluster