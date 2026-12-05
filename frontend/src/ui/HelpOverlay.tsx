import { useState } from 'react';

const SECTIONS: { title: string; items: [string, string][] }[] = [
  {
    title: '🧭 Ansicht',
    items: [
      ['Drehen', 'Linke Maustaste / Zwei-Finger-Ziehen auf freiem Boden'],
      ['Zoomen', 'Scrollrad / Knebel — sanft begrenzt'],
      ['Verschieben (Pan)', 'Rechte Maustaste / Zwei-Finger-Ziehen'],
      ['Vogel- / Schrägansicht', 'Button in der Toolbar unten rechts umschalten'],
    ],
  },
  {
    title: '▬ Wände',
    items: [
      ['Zeichnen', 'Wand-Tool: 1. Klick = Start, 2. Klick = Ende. Endpunkte docken automatisch an vorhandene Wandenden an (≤ 25 cm).'],
      ['Länge ändern', 'Wand anklicken → Impektor: „Länge (m)" oder Exakte Endpunkte X/Z eintippen.'],
      ['Winkel ändern', 'An Nachbarwand: „Winkel zu Nachbarwand (°)". frei: „Winkel Richtung (°)" + Drehpunkt wählen.'],
      ['Verschieben', 'Impektor-Tool ↖: ganze Wand am Körper ziehen oder blaue Kugeln an den Endpunkten.'],
      ['Löschen', 'Wand anklicken → „Löschen" im Inspektor oder Entf-Taste.'],
    ],
  },
  {
    title: '🚪 Türen',
    items: [
      ['Platzieren', 'Tür-Tool: zwei Klicks = Türbreite. Der erste Klick dockt an einen Wandendpunkt an — danach einfach die nächste Wand daneben zeichnen.'],
      ['Verschieben', '↖-Tool: Tür greifen und ziehen (Raster-Snap).'],
      ['Öffnung', 'Impektor: „Öffnet nach" (links/rechts), „Scharnier" (Start-/Endseite), Breite und Ausrichtung (°).'],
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
      ['Platzieren', 'Möbel-Tool: Sofa, Tisch, Stuhl, Sessel, Stehlampe, Bett, Schrank — reale Maße in Metern, maßstabsgetreu im Raum.'],
      ['Eigene Form', '✏ Eigene Form: Umriss per Klicks zeichnen, „Abschließen", dann Größe/Höhe im Inspektor.'],
      ['Verschieben', '↖-Tool: greifen und ziehen.'],
      ['Beschriften', 'Jedes Möbel trägt eine Beschriftung + Maßangabe (B × T × H), editierbar im Inspektor.'],
      ['Überlappung', 'Überschneiden sich zwei Gegenstände, werden ihre Kanten ROT — sonst schwarz.'],
    ],
  },
  {
    title: '⌨️ Tasten & Sonstiges',
    items: [
      ['Entf', 'Löscht das ausgewählte Objekt.'],
      ['ESC', 'Bricht laufende Aktionen ab (Wand, Tür, Maß, Form) und hebt die Auswahl auf.'],
      ['Raster-Snap', '10-cm-Raster, per Checkbox in der Toolbar abschaltbar. Wand-Andocking funktioniert unabhängig davon.'],
      ['Beschriftungen', 'Checkbox „Beschriftungen einblenden" in der Toolbar blendet alle Maß-/Möbel-/Tür-Labels aus oder ein.'],
      ['Speichern', 'Autosave alle 10 s + Button „💾 Speichern". Projektname im Header frei wählbar.'],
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