import { dist } from '../geometry';
import { useStore } from '../store';
import { Field } from './inspector/Field';
import { FurnitureFields } from './inspector/FurnitureFields';
import { MultiInspector } from './inspector/MultiInspector';
import { RotateQuick } from './inspector/RotateQuick';
import { WallAngles, WallKinks, WallLength, WallRotation } from './inspector/WallFields';

export function Inspector() {
  const selectedIds = useStore((s) => s.selectedIds);
  const walls = useStore((s) => s.walls);
  const doors = useStore((s) => s.doors);
  const dimensions = useStore((s) => s.dimensions);
  const furniture = useStore((s) => s.furniture);
  const updateWall = useStore((s) => s.updateWall);
  const updateDoor = useStore((s) => s.updateDoor);
  const updateDimension = useStore((s) => s.updateDimension);
  const remove = useStore((s) => s.remove);

  const single = selectedIds.length === 1 ? selectedIds[0] : null;
  const wall = single ? walls.find((w) => w.id === single) : undefined;
  const door = single ? doors.find((d) => d.id === single) : undefined;
  const dim = single ? dimensions.find((d) => d.id === single) : undefined;
  const furn = single ? furniture.find((f) => f.id === single) : undefined;

  if (selectedIds.length === 0) return null;

  if (selectedIds.length > 1) {
    return <MultiInspector ids={selectedIds} />;
  }
  if (!wall && !door && !dim && !furn) return null;

  return (
    <div className="inspector">
      <div className="inspector-title">
        {furn ? '🪑 Gegenstand' : dim ? '↔ Maß' : door ? '🚪 Tür' : '▬ Wand'}
        <button className="tool-btn small danger" onClick={() => remove(single!)}>Löschen</button>
      </div>

      {(furn || wall || door) && <RotateQuick ids={selectedIds} />}

      {furn && (
        <FurnitureFields f={furn} />
      )}

      {dim && (
        <>
          <Field label="Beschriftung">
            <input
              value={dim.label}
              onChange={(e) => updateDimension(dim.id, { label: e.target.value })}
            />
          </Field>
          <Field label="Abstand (auto)">
            <input value={dist(dim.from, dim.to).toFixed(2) + ' m'} readOnly />
          </Field>
        </>
      )}

      {door && (
        <>
          <div className="field-grid">
            <Field label="Breite (m)">
              <input
                type="number" min={0.4} step={0.1}
                value={Number(door.width.toFixed(2))}
                onChange={(e) => updateDoor(door.id, { width: Math.max(0.4, Number(e.target.value)) })}
              />
            </Field>
            <Field label="Öffnet nach">
              <select
                value={door.swing}
                onChange={(e) => updateDoor(door.id, { swing: Number(e.target.value) as 1 | -1 })}
              >
                <option value={1}>rechts</option>
                <option value={-1}>links</option>
              </select>
            </Field>
            <Field label="Scharnier">
              <select
                value={door.hinge}
                onChange={(e) => updateDoor(door.id, { hinge: e.target.value as 'start' | 'end' })}
              >
                <option value="start">Startseite</option>
                <option value="end">Endseite</option>
              </select>
            </Field>
            <Field label="Ausrichtung (°)">
              <input
                type="number" min={0} max={359} step={1}
                value={Number((((door.rot * 180) / Math.PI) % 360 + 360) % 360 === 0 ? 0 : (((door.rot * 180) / Math.PI) % 360 + 360) % 360).toFixed(0)}
                onChange={(e) => updateDoor(door.id, { rot: (Number(e.target.value) * Math.PI) / 180 })}
              />
            </Field>
          </div>
          <div className="hint">Tür per Drag verschieben – Andockt nicht automatisch, dafür gibt's Raster-Snap.</div>
        </>
      )}

      {wall && (
        <>
          <WallRotation wall={wall} />
          <WallAngles wall={wall} />
          <WallLength wall={wall} />
          <WallKinks wall={wall} />
          <div className="field-grid">
            <Field label="Start X (m)">
              <input type="number" step={0.1} value={Number(wall.a.x.toFixed(2))}
                onChange={(e) => updateWall(wall.id, { a: { x: Number(e.target.value), z: wall.a.z } })} />
            </Field>
            <Field label="Start Z (m)">
              <input type="number" step={0.1} value={Number(wall.a.z.toFixed(2))}
                onChange={(e) => updateWall(wall.id, { a: { x: wall.a.x, z: Number(e.target.value) } })} />
            </Field>
            <Field label="Ende X (m)">
              <input type="number" step={0.1} value={Number(wall.b.x.toFixed(2))}
                onChange={(e) => updateWall(wall.id, { b: { x: Number(e.target.value), z: wall.b.z } })} />
            </Field>
            <Field label="Ende Z (m)">
              <input type="number" step={0.1} value={Number(wall.b.z.toFixed(2))}
                onChange={(e) => updateWall(wall.id, { b: { x: wall.b.x, z: Number(e.target.value) } })} />
            </Field>
          </div>
          <div className="hint">Knick einfügen: ausgewählte Wand am hellblauen Kästchen in der Segmentmitte greifen und ziehen. Knick entfernen: Doppelklick auf den orangefarbenen Punkt.</div>
        </>
      )}
    </div>
  );
}

export type { Door, Dimension } from '../types';
