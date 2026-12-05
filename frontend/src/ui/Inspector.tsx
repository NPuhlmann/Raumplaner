import { useEffect } from 'react';
import { useStore } from '../store';
import type { Door, Dimension, Furniture } from '../types';

export function Inspector() {
  const selectedId = useStore((s) => s.selectedId);
  const walls = useStore((s) => s.walls);
  const doors = useStore((s) => s.doors);
  const dimensions = useStore((s) => s.dimensions);
  const furniture = useStore((s) => s.furniture);
  const update = useStore((s) => s.update);
  const remove = useStore((s) => s.remove);

  const wall = walls.find((w) => w.id === selectedId);
  const door = doors.find((d) => d.id === selectedId);
  const dim = dimensions.find((d) => d.id === selectedId);
  const furn = furniture.find((f) => f.id === selectedId);

  if (!selectedId) return null;
  if (!wall && !door && !dim && !furn) return null;

  return (
    <div className="inspector">
      <div className="inspector-title">
        {furn ? '🪑 Gegenstand' : dim ? '↔ Maß' : door ? '🚪 Tür' : '▬ Wand'}
        <button className="tool-btn small danger" onClick={() => remove(selectedId)}>Löschen</button>
      </div>

      {furn && (
        <FurnitureFields f={furn} update={update} />
      )}

      {dim && (
        <>
          <Field label="Beschriftung">
            <input
              value={dim.label}
              onChange={(e) => update(dim.id, { label: e.target.value })}
            />
          </Field>
          <Field label="Abstand (auto)">
            <input value={dist(dim.from, dim.to).toFixed(2) + ' m'} readOnly />
          </Field>
        </>
      )}

      {door && (
        <>
          <Field label="Breite (m)">
            <input
              type="number" min={0.5} step={0.1}
              value={door.width}
              onChange={(e) => update(door.id, { width: Math.max(0.4, Number(e.target.value)) })}
            />
          </Field>
        </>
      )}

      {wall && (
        <>
          <Field label="Länge (m)">
            <input
              type="number" min={0.1} step={0.1}
              value={Number(dist(wall.a, wall.b).toFixed(2))}
              onChange={(e) => resizeWall(wall, Number(e.target.value))}
            />
          </Field>
          <div className="field-grid">
            <Field label="Start X (m)">
              <input type="number" step={0.1} value={Number(wall.a.x.toFixed(2))}
                onChange={(e) => update(wall.id, { a: { x: Number(e.target.value), z: wall.a.z } })} />
            </Field>
            <Field label="Start Z (m)">
              <input type="number" step={0.1} value={Number(wall.a.z.toFixed(2))}
                onChange={(e) => update(wall.id, { a: { x: wall.a.x, z: Number(e.target.value) } })} />
            </Field>
            <Field label="Ende X (m)">
              <input type="number" step={0.1} value={Number(wall.b.x.toFixed(2))}
                onChange={(e) => update(wall.id, { b: { x: Number(e.target.value), z: wall.b.z } })} />
            </Field>
            <Field label="Ende Z (m)">
              <input type="number" step={0.1} value={Number(wall.b.z.toFixed(2))}
                onChange={(e) => update(wall.id, { b: { x: wall.b.x, z: Number(e.target.value) } })} />
            </Field>
          </div>
        </>
      )}
    </div>
  );
}

function FurnitureFields({ f, update }: { f: Furniture; update: ReturnType<typeof useStore.getState>['update'] }) {
  return (
    <>
      <Field label="Beschriftung">
        <input value={f.label} onChange={(e) => update(f.id, { label: e.target.value })} />
      </Field>
      <div className="field-grid">
        <Field label="Breite (m)">
          <input type="number" min={0.05} step={0.05} value={f.w}
            onChange={(e) => update(f.id, { w: Math.max(0.05, Number(e.target.value)) })} />
        </Field>
        <Field label="Tiefe (m)">
          <input type="number" min={0.05} step={0.05} value={f.d}
            onChange={(e) => update(f.id, { d: Math.max(0.05, Number(e.target.value)) })} />
        </Field>
        <Field label="Höhe (m)">
          <input type="number" min={0.05} step={0.05} value={f.h}
            onChange={(e) => update(f.id, { h: Math.max(0.05, Number(e.target.value)) })} />
        </Field>
        <Field label="Drehung (°)">
          <input type="number" step={15} value={Math.round((f.rot * 180) / Math.PI)}
            onChange={(e) => update(f.id, { rot: (Number(e.target.value) * Math.PI) / 180 })} />
        </Field>
        <Field label="Position X (m)">
          <input type="number" step={0.1} value={Number(f.x.toFixed(2))}
            onChange={(e) => update(f.id, { x: Number(e.target.value) })} />
        </Field>
        <Field label="Position Z (m)">
          <input type="number" step={0.1} value={Number(f.z.toFixed(2))}
            onChange={(e) => update(f.id, { z: Number(e.target.value) })} />
        </Field>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(b.x - a.x, b.z - a.z);

/** Change wall length keeping direction and start point fixed. */
function resizeWall(wall: { id: string; a: { x: number; z: number }; b: { x: number; z: number } }, newLen: number) {
  const len = dist(wall.a, wall.b);
  if (len === 0 || newLen <= 0) return;
  const ux = (wall.b.x - wall.a.x) / len;
  const uz = (wall.b.z - wall.a.z) / len;
  useStore.getState().update(wall.id, {
    b: { x: wall.a.x + ux * newLen, z: wall.a.z + uz * newLen },
  });
}

/** Global keyboard shortcuts: ESC cancels, Delete removes selection. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.key === 'Escape') {
        s.setPendingWall(null);
        s.setPendingDim(null);
        s.cancelCustom();
        s.setSelected(null);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedId) {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        s.remove(s.selectedId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export type { Door, Dimension };