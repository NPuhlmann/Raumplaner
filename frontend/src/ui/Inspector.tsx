import { useEffect, useState } from 'react';
import { useStore } from '../store';
import type { Door, Dimension, Furniture, Vec2, Wall } from '../types';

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
          <div className="field-grid">
            <Field label="Breite (m)">
              <input
                type="number" min={0.4} step={0.1}
                value={Number(door.width.toFixed(2))}
                onChange={(e) => update(door.id, { width: Math.max(0.4, Number(e.target.value)) })}
              />
            </Field>
            <Field label="Öffnet nach">
              <select
                value={door.swing}
                onChange={(e) => update(door.id, { swing: Number(e.target.value) as 1 | -1 })}
              >
                <option value={1}>rechts</option>
                <option value={-1}>links</option>
              </select>
            </Field>
            <Field label="Scharnier">
              <select
                value={door.hinge}
                onChange={(e) => update(door.id, { hinge: e.target.value as 'start' | 'end' })}
              >
                <option value="start">Startseite</option>
                <option value="end">Endseite</option>
              </select>
            </Field>
            <Field label="Ausrichtung (°)">
              <input
                type="number" min={0} max={359} step={1}
                value={Number((((door.rot * 180) / Math.PI) % 360 + 360) % 360 === 0 ? 0 : (((door.rot * 180) / Math.PI) % 360 + 360) % 360).toFixed(0)}
                onChange={(e) => update(door.id, { rot: (Number(e.target.value) * Math.PI) / 180 })}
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

/** Absolute direction angle of the wall (rotation around a pivot endpoint). */
function WallRotation({ wall }: { wall: Wall }) {
  const update = useStore((s) => s.update);
  const [pivot, setPivot] = useState<'a' | 'b'>('a');

  const fixed = pivot === 'a' ? wall.a : wall.b;
  const free = pivot === 'a' ? wall.b : wall.a;
  const len = dist(wall.a, wall.b);
  // angle in degrees of free end relative to pivot, 0..360
  const angle = ((Math.atan2(free.z - fixed.z, free.x - fixed.x) * 180) / Math.PI + 360) % 360;

  const setAngle = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const target = {
      x: fixed.x + Math.cos(rad) * len,
      z: fixed.z + Math.sin(rad) * len,
    };
    update(wall.id, pivot === 'a' ? { b: target } : { a: target });
  };

  return (
    <div className="field-grid">
      <Field label="Winkel Richtung (°)">
        <input
          type="number"
          min={0}
          max={359}
          step={1}
          value={Number(angle.toFixed(1))}
          onChange={(e) => setAngle(Number(e.target.value))}
        />
      </Field>
      <Field label="Drehen um">
        <select value={pivot} onChange={(e) => setPivot(e.target.value as 'a' | 'b')}>
          <option value="a">{pivot === 'a' ? 'Startpunkt' : 'Endpunkt'}</option>
          <option value="b">{pivot === 'a' ? 'Endpunkt' : 'Startpunkt'}</option>
        </select>
      </Field>
    </div>
  );
}

/** Angle input for each docked connection of the selected wall. */
function WallAngles({ wall }: { wall: Wall }) {
  const walls = useStore((s) => s.walls);
  const update = useStore((s) => s.update);
  const TOL = 0.01;

  const connections: { other: Wall; shared: Vec2; myOther: Vec2; theirOther: Vec2; angle: number }[] = [];
  for (const w of walls) {
    if (w.id === wall.id) continue;
    for (const [myEnd, myOther] of [[wall.a, wall.b], [wall.b, wall.a]] as const) {
      for (const [wEnd, wOther] of [[w.a, w.b], [w.b, w.a]] as const) {
        if (Math.hypot(myEnd.x - wEnd.x, myEnd.z - wEnd.z) < TOL) {
          // angle between the two wall directions at the shared point
          const v1 = { x: myOther.x - myEnd.x, z: myOther.z - myEnd.z };
          const v2 = { x: wOther.x - wEnd.x, z: wOther.z - wEnd.z };
          const l1 = Math.hypot(v1.x, v1.z);
          const l2 = Math.hypot(v2.x, v2.z);
          if (l1 > 0 && l2 > 0) {
            const cos = (v1.x * v2.x + v1.z * v2.z) / (l1 * l2);
            connections.push({
              other: w,
              shared: myEnd,
              myOther,
              theirOther: wOther,
              angle: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI,
            });
          }
        }
      }
    }
  }

  const setAngle = (conn: (typeof connections)[number], deg: number) => {
    const rad = (deg * Math.PI) / 180;
    // direction of the other wall, rotated by the requested angle
    const base = Math.atan2(conn.theirOther.z - conn.shared.z, conn.theirOther.x - conn.shared.x);
    const len = Math.hypot(conn.myOther.x - conn.shared.x, conn.myOther.z - conn.shared.z);
    // rotate around the shared point toward the other wall's direction
    const sign = conn.myOther.z <= conn.shared.z ? 1 : -1;
    const ang = base + sign * rad;
    update(wall.id, {
      [conn.myOther === wall.b ? 'b' : 'a']: {
        x: conn.shared.x + Math.cos(ang) * len,
        z: conn.shared.z + Math.sin(ang) * len,
      },
    } as any);
  };

  if (connections.length === 0) return null;
  return (
    <>
      {connections.map((conn, i) => (
        <Field key={i} label={`Winkel zu Nachbarwand (°)`}>
          <input
            type="number"
            min={0}
            max={180}
            step={1}
            value={Number(conn.angle.toFixed(1))}
            onChange={(e) => setAngle(conn, Number(e.target.value))}
          />
        </Field>
      ))}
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