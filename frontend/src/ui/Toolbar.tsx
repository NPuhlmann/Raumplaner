import { furnitureDefaults, useStore } from '../store';
import type { FurnitureKind, Tool } from '../types';

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: 'select', label: '↖ Auswählen', hint: 'Klick wählt aus & hält das Eigenschaften-Panel offen. Drag auf freiem Boden = Gummiband-Mehrfachauswahl, Shift+Klick fügt hinzu, gemeinsam Verschiebbar. Ausgewählte Wand: Endpunkte (blau), Knick-Punkte (orange, Doppelklick entfernt) und Segmentmitte (hellblau = Knick einfügen) ziehen. Entf = löschen.' },
  { id: 'wall', label: '▬ Wand', hint: 'Drag = Wand von Start bis Loslassen (Länge wird beschriftet). Alternativ zwei Klicks (Start, Ende). ESC bricht ab.' },
  { id: 'door', label: '🚪 Tür', hint: 'Klick in Wandnähe (≤ 0,5 m) fügt eine Tür an dieser Stelle ein (0,90 m, entlang der Wand). Sonst zwei Klicks = freie Türbreite. Im Auswähl-Modus verschiebbar; Öffnungsrichtung, Scharnier und Breite im Inspektor.' },
  { id: 'dimension', label: '↔ Maß', hint: 'Zwei Klicks für eine Maßlinie (Abstand). Label im Inspektoren-Feld änderbar.' },
  { id: 'furniture', label: '🪑 Möbel', hint: 'Cursor ans Ziel bewegen, dann Möbel-Knopf klicken — es wird genau dort platziert (auch auf/ueber vorhandenen Moebeln).' },
  { id: 'custom', label: '✏ Eigene Form', hint: 'Umriss zeichnen (Klicks) mit Rechtsklick/ESC abschließen, dann Größe im Inspektoren.' },
];

const KINDS: { id: FurnitureKind; label: string }[] = [
  { id: 'sofa', label: '🛋 Sofa' },
  { id: 'tisch', label: '🍽 Tisch' },
  { id: 'stuhl', label: '🪑 Stuhl' },
  { id: 'sessel', label: '💺 Sessel' },
  { id: 'stehlampe', label: '💡 Stehlampe' },
  { id: 'bett', label: '🛏 Bett' },
  { id: 'schrank', label: '🚪 Schrank' },
  { id: 'custom', label: '✏ Eigene Form' },
];

export function Toolbar() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const snapEnabled = useStore((s) => s.snapEnabled);
  const setSnap = useStore((s) => s.setSnap);
  const viewMode = useStore((s) => s.viewMode);
  const setViewMode = useStore((s) => s.setViewMode);

  const active = TOOLS.find((t) => t.id === tool);

  return (
    <div className="toolbar">
      <div className="toolbar-row">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={`tool-btn ${tool === t.id ? 'active' : ''}`}
            onClick={() => setTool(t.id)}
            title={t.hint}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tool === 'furniture' && (
        <div className="toolbar-row kinds">
          {KINDS.map((k) => (
            <button
              key={k.id}
              className="kind-btn"
              onClick={() => {
                if (k.id === 'custom') {
                  setTool('custom');
                  return;
                }
                const s = useStore.getState();
                const d = furnitureDefaults(k.id);
                // place at the cursor; if the pointer is not over the plan
                // yet (no hover position), fall back to the viewport center
                const p = s.hoverPoint ?? { x: 0, z: 0 };
                s.addFurniture({
                  kind: k.id, x: p.x, z: p.z,
                  rot: 0, w: d.w, d: d.d, h: d.h, label: d.label,
                });
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
      )}

      {tool === 'custom' && <CustomShapeHint />}

      <div className="toolbar-row options">
        <label>
          <input type="checkbox" checked={snapEnabled} onChange={(e) => setSnap(e.target.checked)} />
          Raster-Snap (10 cm)
        </label>
        <LabelsToggle />
        <button className="tool-btn" onClick={() => setViewMode(viewMode === 'top' ? 'free' : 'top')}>
          {viewMode === 'top' ? '🛰 Schrägansicht' : '🛰 Vogelperspektive'}
        </button>
      </div>

      {active && <div className="hint">{active.hint}</div>}
    </div>
  );
}

function LabelsToggle() {
  const showLabels = useStore((s) => s.showLabels);
  const setShowLabels = useStore((s) => s.setShowLabels);
  return (
    <label>
      <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
      Beschriftungen einblenden
    </label>
  );
}

function CustomShapeHint() {
  const points = useStore((s) => s.customPoints);
  const commitCustom = useStore((s) => s.commitCustom);
  return (
    <div className="toolbar-row options">
      <span>
        Umriss zeichnen: Klicks auf den Boden ({points.length} Punkte) —{' '}
        <button className="tool-btn small" onClick={commitCustom}>Abschließen</button>{' '}
        oder ESC zum Abbrechen. Danach Größe/Beschriftung im Inspektor anpassen.
      </span>
    </div>
  );
}