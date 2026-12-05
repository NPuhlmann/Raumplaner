import { useState } from 'react';
import { dist, scaleWall, wallLength } from '../../geometry';
import { useStore } from '../../store';
import type { Vec2, Wall } from '../../types';
import { Field } from './Field';

/** Absolute direction angle of the wall (rotation around a pivot endpoint). */
export function WallRotation({ wall }: { wall: Wall }) {
  const updateWall = useStore((s) => s.updateWall);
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
    updateWall(wall.id, pivot === 'a' ? { b: target } : { a: target });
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
export function WallAngles({ wall }: { wall: Wall }) {
  const walls = useStore((s) => s.walls);
  const updateWall = useStore((s) => s.updateWall);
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
    // base = Richtung der Nachbarwand am gemeinsamen Punkt (shared -> theirOther)
    const base = Math.atan2(conn.theirOther.z - conn.shared.z, conn.theirOther.x - conn.shared.x);
    const len = Math.hypot(conn.myOther.x - conn.shared.x, conn.myOther.z - conn.shared.z);
    // 2D-Kreuzprodukt (myOther - shared) x (theirOther - shared): > 0 heißt, myOther liegt
    // aktuell gegen den Uhrzeigersinn (links) der Nachbarrichtung.
    const cross =
      (conn.myOther.x - conn.shared.x) * (conn.theirOther.z - conn.shared.z) -
      (conn.myOther.z - conn.shared.z) * (conn.theirOther.x - conn.shared.x);
    // Drehe von base aus um genau den gewünschten Innenwinkel – auf der Seite, auf der
    // myOther aktuell liegt: cross > 0 => gegen Uhrzeigersinn (base + angle), sonst
    // im Uhrzeigersinn (base - angle). So bleibt der Winkel zwischen eigener Wandrichtung
    // (shared -> myOther) und Nachbarrichtung (shared -> theirOther) exakt `deg`.
    const ang = cross > 0 ? base + rad : base - rad;
    const target = {
      x: conn.shared.x + Math.cos(ang) * len,
      z: conn.shared.z + Math.sin(ang) * len,
    };
    if (conn.myOther === wall.b) updateWall(wall.id, { b: target });
    else updateWall(wall.id, { a: target });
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

/** Length input: scales the whole wall polyline (keeps shape) from endpoint a. */
export function WallLength({ wall }: { wall: Wall }) {
  return (
    <Field label="Länge gesamt (m)">
      <input
        type="number" min={0.1} step={0.1}
        value={Number(wallLength(wall).toFixed(2))}
        onChange={(e) => resizeWall(wall, Number(e.target.value))}
      />
    </Field>
  );
}

/** List of interior kink points of a wall with per-point delete. */
export function WallKinks({ wall }: { wall: Wall }) {
  const updateWall = useStore((s) => s.updateWall);
  const pts = wall.points ?? [];
  if (pts.length === 0) return null;
  return (
    <>
      {pts.map((p, i) => (
        <div className="field-grid" key={i}>
          <Field label={`Knick ${i + 1} X (m)`}>
            <input
              type="number" step={0.1} value={Number(p.x.toFixed(2))}
              onChange={(e) => {
                const next = pts.map((old, j) => (j === i ? { x: Number(e.target.value), z: old.z } : old));
                updateWall(wall.id, { points: next });
              }}
            />
          </Field>
          <Field label={`Knick ${i + 1} Z (m)`}>
            <input
              type="number" step={0.1} value={Number(p.z.toFixed(2))}
              onChange={(e) => {
                const next = pts.map((old, j) => (j === i ? { x: old.x, z: Number(e.target.value) } : old));
                updateWall(wall.id, { points: next });
              }}
            />
          </Field>
          <Field label=" ">
            <button
              className="tool-btn small danger"
              onClick={() => {
                const next = pts.filter((_, j) => j !== i);
                updateWall(wall.id, { points: next.length ? next : undefined });
              }}
            >
              Knick entfernen
            </button>
          </Field>
        </div>
      ))}
    </>
  );
}

/** Change wall length (keeps shape, scales the whole polyline from endpoint a). */
function resizeWall(wall: Wall, newLen: number) {
  if (newLen <= 0) return;
  useStore.getState().updateWall(wall.id, scaleWall(wall, newLen));
}
