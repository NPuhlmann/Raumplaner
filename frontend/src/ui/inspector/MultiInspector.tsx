import { useState } from 'react';
import { rotateWall } from '../../geometry';
import { useStore } from '../../store';
import { Field } from './Field';

/** Panel for multi-selection: move together via drag, rotate/delete together here. */
export function MultiInspector({ ids }: { ids: string[] }) {
  const remove = useStore((s) => s.remove);
  const [rotDelta, setRotDelta] = useState(15);

  const rotateAll = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const s = useStore.getState();
    for (const id of s.selectedIds) {
      const f = s.furniture.find((x) => x.id === id);
      if (f) s.updateFurniture(id, { rot: f.rot + rad });
      const d = s.doors.find((x) => x.id === id);
      if (d) s.updateDoor(id, { rot: d.rot + rad });
      const w = s.walls.find((x) => x.id === id);
      if (w) s.updateWall(id, rotateWall(w, rad));
    }
  };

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
      <div className="hint">
        Ziehen verschiebt alle ausgewählten Objekte gemeinsam (Abstände bleiben erhalten).
        Markierung aufheben: Klick auf freien Boden oder ESC.
      </div>
    </div>
  );
}
