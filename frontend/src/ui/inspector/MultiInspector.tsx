import { useState } from 'react';
import { rotateSelection } from '../../scene/drag';
import { useStore } from '../../store';
import { Field } from './Field';
import { RotateQuick } from './RotateQuick';

/** Panel for multi-selection: move together via drag, rotate/delete together here. */
export function MultiInspector({ ids }: { ids: string[] }) {
  const remove = useStore((s) => s.remove);
  const [rotDelta, setRotDelta] = useState(15);

  const rotateAll = (deg: number) => rotateSelection(ids, (deg * Math.PI) / 180);

  return (
    <div className="inspector">
      <div className="inspector-title">
        ✨ {ids.length} Objekte ausgewählt
        <button
          className="tool-btn small danger"
          onClick={() => { for (const id of [...ids]) remove(id); }}
        >
          Alle löschen
        </button>
      </div>
      <div className="field-grid">
        <Field label="Drehen um (°)">
          <input
            type="number" step={5} defaultValue={15}
            onChange={(e) => setRotDelta(Number(e.target.value))}
          />
        </Field>
        <Field label="Anwenden">
          <button className="tool-btn small" onClick={() => rotateAll(rotDelta)}>Alle drehen</button>
        </Field>
      </div>
      <RotateQuick ids={ids} label="Auswahl drehen" />
      <div className="hint">
        Ziehen verschiebt alle ausgewählten Objekte gemeinsam (Abstände bleiben erhalten).
        Drehen dreht die gesamte Auswahl starr um den Mittelpunkt der Auswahl — oder greife
        den blauen Drehgriff in der 3D-Ansicht. Markierung aufheben: Klick auf freien Boden
        oder ESC.
      </div>
    </div>
  );
}
