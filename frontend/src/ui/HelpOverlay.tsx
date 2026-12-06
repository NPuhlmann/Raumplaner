import { useState } from 'react';

const SECTIONS: { title: string; items: [string, string][] }[] = [
  {
    title: '🧭 Ansicht',
    items: [
      ['Drehen', 'Linke Maustaste auf freiem Boden (im ↖- und ▬-Modus zeichnet/zieht man dort stattdessen Auswahlrechteck bzw. Wand)'],
      ['Zoomen', 'Scrollrad / Knebel — sanft begrenzt'],
      ['Verschieben (Pan)', 'Rechte Maustaste / Zwei-Finger-Ziehen'],
      ['Vogel- / Schrägansicht', 'Button in der Toolbar unten rechts umschalten'],
    ],
  },
  {
    title: '▬ Wände',
    items: [
      ['Zeichnen (Drag)', 'Wand-Tool: Maustaste drücken, bis zum Ende ziehen, loslassen — die Wand entsteht direkt. Endpunkte docken automatisch an vorhandene Wandenden an (≤ 25 cm).'],
      ['Zeichnen (Klicks)', 'Wand-Tool: 1. Klick = Start, 2. Klick = Ende (alternativ zum Drag).'],
      ['Knick einfügen', '↖-Tool: Wand anklicken → hellblaues Kästchen in der Segmentmitte greifen und ziehen. Doppelklick auf einen orangefarbenen Knick-Punkt entfernt ihn wieder.'],
      ['Länge ändern', 'Wand anklicken → Inspektor: „Länge gesamt (m)" (skaliert die ganze Wand) oder exakte Endpunkte X/Z eintippen; blaue Kugeln an den Endpunkten ziehen.'],
      ['Winkel ändern', 'An Nachbarwand: „Winkel zu Nachbarwand (°)". frei: „Winkel Richtung (°)" + Drehpunkt wählen.'],
      ['Verschieben', '↖-Tool: ganze Wand am Körper ziehen.'],
      ['Löschen', 'Wand anklicken → „Löschen" im Inspektor oder Entf-Taste.'],
    ],
  },
  {
    title: '🚪 Türen',
    items: [
      ['Platzieren (Klick)', 'Tür-Tool: Klick in Wandnähe (≤ 0,5 m) fügt sofort eine 0,90-m-Tür an dieser Stelle ein, ausgerichtet entlang der Wand.'],
      ['Platzieren (frei)', 'Tür-Tool abseits von Wänden: zwei Klicks = Türbreite (dockt an Wandenden an).'],
      ['Verschieben', '↖-Tool: Tür greifen und ziehen (Raster-Snap).'],
      ['Öffnung', 'Inspektor: „Öffnet nach" (links/rechts), „Scharnier" (Start-/Endseite), Breite und Ausrichtung (°).'],
      ['Löschen', 'Tür anklicken → „Löschen" oder Entf.'],
    ],
  },
  {
    title: '↔ Maße',
    items: [
      ['Zeichnen', 'Maß-Tool: zwei Klicks für eine Maßlinie — der Abstand wird automatisch beschriftet.'],
      ['Beschriften', 'Maßlinie anklicken → Beschriftung im Inspektor überschreiben (z. B. Abstände zwischen Wänden).'],
    ],
  },
  {
    title: '🪑 Gegenstände',
    items: [
      ['Platzieren', 'Möbel-Tool: Möbel-Art wählen — ein blauer Geist folgt dem Cursor — und mit Klick auf den Plan genau dort ablegen (auch auf/über vorhandenen Möbeln). ESC bricht ab. Sofa, Tisch, Stuhl, Sessel, Stehlampe, Bett, Schrank — reale Maße in Metern.'],
      ['Eigene Form', '✏ Eigene Form: Umriss per Klicks zeichnen, „Abschließen", dann Größe/Höhe im Inspektor.'],
      ['Panel bei Klick', '↖-Tool: Linksklick auf ein Möbel öffnet das Eigenschaften-Panel und lässt es offen (auch wenn die Maus weiterfährt).'],
      ['Verschieben', '↖-Tool: greifen und ziehen.'],
      ['Beschriften', 'Jedes Möbel trägt eine Beschriftung + Maßangabe (B × T × H), editierbar im Inspektor.'],
      ['Überlappung', 'Überschneiden sich zwei Gegenstände, werden ihre Kanten ROT — sonst schwarz.'],
    ],
  },
  {
    title: '✨ Mehrfachauswahl (↖-Tool)',
    items: [
      ['Gummiband', 'Auf freiem Boden ziehen = blaues Auswahlrechteck. Alles, was das Rechteck berührt, wird ausgewählt (Wände, Türen, Maße, Möbel).'],
      ['Shift + Klick', 'Fügt einzelne Objekte/Wände zur Auswahl hinzu bzw. entfernt sie wieder.'],
      ['Gemeinsam verschieben', 'Eines der ausgewählten Objekte greifen und ziehen — alle bewegen sich mit, Abstände und Winkel bleiben erhalten.'],
      ['Drehen', 'Blauer Drehgriff (Kugel mit gestrichelter Linie) greifen und ziehen — bei einzelnem Objekt rotiert es um seinen eigenen Mittelpunkt (wie in PowerPoint), bei Mehrfachauswahl um den Mittelpunkt aller ausgewählten Objekte. Alternativ im Inspektor: „⟲/⟳ 90°" oder das Winkelfeld.'],
      ['Alles löschen', 'Entf oder „Alle löschen" im Inspektor.'],
    ],
  },
  {
    title: '⌨️ Tasten & Sonstiges',
    items: [
      ['Entf', 'Löscht alle ausgewählten Objekte.'],
      ['ESC', 'Bricht laufende Aktionen ab (Wand, Tür, Maß, Form) und hebt die Auswahl auf.'],
      ['Raster-Snap', '10-cm-Raster, per Checkbox in der Toolbar abschaltbar. Wand-Andocking funktioniert unabhängig davon.'],
      ['Beschriftungen', 'Checkbox „Beschriftungen einblenden" in der Toolbar blendet alle Maß-/Möbel-/Tür-Labels aus oder ein.'],
      ['Speichern', 'Autosave alle 10 s + Button „💾 Speichern". Planname im Header frei wählbar.'],
    ],
  },
];

export function HelpOverlay() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className="help-btn"
        title="Bedienungsanleitung"
        onClick={() => setOpen(true)}
      >
        ?
      </button>
      {open && (
        <div className="help-backdrop" onClick={() => setOpen(false)}>
          <div className="help-modal" onClick={(e) => e.stopPropagation()}>
            <div className="help-header">
              <h2>Bedienungsanleitung</h2>
              <button className="help-close" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="help-body">
              {SECTIONS.map((s) => (
                <section key={s.title}>
                  <h3>{s.title}</h3>
                  <table>
                    <tbody>
                      {s.items.map(([k, v]) => (
                        <tr key={k}>
                          <td className="help-key">{k}</td>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}