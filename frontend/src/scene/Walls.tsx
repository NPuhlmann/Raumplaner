import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useStore, snap, snapEndpoint } from '../store';
import type { Vec2, Wall } from '../types';

const WALL_HEIGHT = 2.5;
const WALL_THICKNESS = 0.1;
const HANDLE_SIZE = 0.18;

export function Walls() {
  const walls = useStore((s) => s.walls);
  const doors = useStore((s) => s.doors);
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);

  return (
    <group>
      {walls.map((w) => (
        <WallMesh
          key={w.id}
          wall={w}
          doorT={doors.filter((d) => d.kind === 'wall' && d.wallId === w.id)}
          selected={selectedId === w.id}
          interactive={tool === 'select'}
          onSelect={() => setSelected(w.id)}
        />
      ))}
    </group>
  );
}

function WallMesh({ wall, doorT, selected, interactive, onSelect }: {
  wall: Wall;
  doorT: { t: number; width: number; id: string }[];
  selected: boolean;
  interactive: boolean;
  onSelect: () => void;
}) {
  // segments of wall split by doors (doors create openings)
  const segments = useMemo(() => {
    const len = Math.hypot(wall.b.x - wall.a.x, wall.b.z - wall.a.z);
    if (len === 0) return [];
    const ux = (wall.b.x - wall.a.x) / len;
    const uz = (wall.b.z - wall.a.z) / len;
    const cuts = [...doorT]
      .sort((a, b) => a.t - b.t)
      .map((d) => [Math.max(0, d.t - d.width / 2), Math.min(len, d.t + d.width / 2)] as const);
    const segs: { from: number; to: number }[] = [];
    let cursor = 0;
    for (const [s, e] of cuts) {
      if (s > cursor) segs.push({ from: cursor, to: s });
      cursor = Math.max(cursor, e);
    }
    if (cursor < len) segs.push({ from: cursor, to: len });
    return segs.map((s) => ({
      start: { x: wall.a.x + ux * s.from, z: wall.a.z + uz * s.from },
      end: { x: wall.a.x + ux * s.to, z: wall.a.z + uz * s.to },
    }));
  }, [wall, doorT]);

  const color = selected ? '#4f9cf9' : '#333333';

  return (
    <group>
      {segments.map((seg, i) => {
        const len = Math.hypot(seg.end.x - seg.start.x, seg.end.z - seg.start.z);
        if (len < 0.01) return null;
        const angle = Math.atan2(seg.end.z - seg.start.z, seg.end.x - seg.start.x);
        const cx = (seg.start.x + seg.end.x) / 2;
        const cz = (seg.start.z + seg.end.z) / 2;
        return (
          <mesh
            key={i}
            position={[cx, WALL_HEIGHT / 2, cz]}
            rotation={[0, -angle, 0]}
            onClick={interactive ? (e) => { e.stopPropagation(); onSelect(); } : undefined}
            onPointerDown={interactive ? (e) => startWallDrag(e, wall) : undefined}
            onPointerMove={interactive ? onWallDrag : undefined}
            onPointerUp={interactive ? endWallDrag : undefined}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[len, WALL_HEIGHT, WALL_THICKNESS]} />
            <meshStandardMaterial color={color} />
          </mesh>
        );
      })}

      {/* selection highlight line */}
      {selected && (
        <Line
          points={[
            [wall.a.x, 0.02, wall.a.z],
            [wall.b.x, 0.02, wall.b.z],
          ]}
          color="#4f9cf9"
          lineWidth={3}
        />
      )}

      {/* endpoint drag handles (only while selected) */}
      {selected && interactive && (
        <>
          <EndpointHandle point={wall.a} which="a" wallId={wall.id} />
          <EndpointHandle point={wall.b} which="b" wallId={wall.id} />
        </>
      )}
    </group>
  );
}

/** Draggable sphere at a wall endpoint: changes length and angle. */
function EndpointHandle({ point, which, wallId }: { point: Vec2; which: 'a' | 'b'; wallId: string }) {
  const update = useStore((s) => s.update);
  const [dragging, setDragging] = useState(false);
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hit = useRef(new THREE.Vector3());
  const snapEnabled = useStore((s) => s.snapEnabled);
  const gridSize = useStore((s) => s.gridSize);

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setDragging(true);
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(plane.current, hit.current)) return;
    let p: Vec2 = { x: hit.current.x, z: hit.current.z };
    if (snapEnabled) {
      p = { x: snap(p.x, gridSize), z: snap(p.z, gridSize) };
    }
    // dock to nearby existing wall endpoints
    p = snapEndpoint(p, wallId);
    update(wallId, { [which]: p } as any);
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    (e.target as Element).releasePointerCapture(e.pointerId);
  };

  return (
    <mesh
      position={[point.x, WALL_HEIGHT / 2, point.z]}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
    >
      <sphereGeometry args={[HANDLE_SIZE, 16, 16]} />
      <meshStandardMaterial color={dragging ? '#2b6cb0' : '#4f9cf9'} />
    </mesh>
  );
}

/* ---------- drag whole wall (translate both endpoints) ---------- */

let wallDrag: { wallId: string; startX: number; startZ: number; a: Vec2; b: Vec2 } | null = null;
const wallDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const wallDragHit = new THREE.Vector3();

function startWallDrag(e: ThreeEvent<PointerEvent>, wall: Wall) {
  if (!e.ray.intersectPlane(wallDragPlane, wallDragHit)) return;
  wallDrag = { wallId: wall.id, startX: wallDragHit.x, startZ: wallDragHit.z, a: wall.a, b: wall.b };
  (e.target as Element).setPointerCapture(e.pointerId);
}

function onWallDrag(e: ThreeEvent<PointerEvent>) {
  if (!wallDrag) return;
  e.stopPropagation();
  if (!e.ray.intersectPlane(wallDragPlane, wallDragHit)) return;
  let dx = wallDragHit.x - wallDrag.startX;
  let dz = wallDragHit.z - wallDrag.startZ;
  const { snapEnabled, gridSize } = useStore.getState();
  if (snapEnabled) {
    dx = snap(dx, gridSize);
    dz = snap(dz, gridSize);
  }
  useStore.getState().update(wallDrag.wallId, {
    a: { x: wallDrag.a.x + dx, z: wallDrag.a.z + dz },
    b: { x: wallDrag.b.x + dx, z: wallDrag.b.z + dz },
  } as any);
}

/** Walls sharing an endpoint with the given wall (docked connections). */
export function dockedWalls(wallId: string): { wall: Wall; shared: Vec2; otherEnd: Vec2 }[] {
  const walls = useStore.getState().walls;
  const me = walls.find((w) => w.id === wallId);
  if (!me) return [];
  const TOL = 0.01;
  const result: { wall: Wall; shared: Vec2; otherEnd: Vec2 }[] = [];
  for (const w of walls) {
    if (w.id === wallId) continue;
    for (const [myEnd, myOther] of [[me.a, me.b], [me.b, me.a]] as const) {
      for (const [wEnd, wOther] of [[w.a, w.b], [w.b, w.a]] as const) {
        if (Math.hypot(myEnd.x - wEnd.x, myEnd.z - wEnd.z) < TOL) {
          result.push({ wall: w, shared: myEnd, otherEnd: wOther });
        }
      }
    }
  }
  return result;
}

function endWallDrag(e: ThreeEvent<PointerEvent>) {
  if (!wallDrag) return;
  e.stopPropagation();
  wallDrag = null;
  (e.target as Element).releasePointerCapture(e.pointerId);
}

/** Ghost wall preview while drawing. */
export function PendingWall() {
  const pending = useStore((s) => s.pendingWall);
  const hoverPoint = useStore((s) => s.hoverPoint);
  const snapEnabled = useStore((s) => s.snapEnabled);
  const gridSize = useStore((s) => s.gridSize);

  if (!pending) return null;
  const b = hoverPoint ?? pending.a;
  const bx = snapEnabled ? snap(b.x, gridSize) : b.x;
  const bz = snapEnabled ? snap(b.z, gridSize) : b.z;
  const len = Math.hypot(bx - pending.a.x, bz - pending.a.z);
  const angle = Math.atan2(bz - pending.a.z, bx - pending.a.x);

  return (
    <mesh
      position={[(pending.a.x + bx) / 2, WALL_HEIGHT / 2, (pending.a.z + bz) / 2]}
      rotation={[0, -angle, 0]}
    >
      <boxGeometry args={[len, WALL_HEIGHT, WALL_THICKNESS]} />
      <meshStandardMaterial color="#4f9cf9" transparent opacity={0.4} />
    </mesh>
  );
}

export { WALL_HEIGHT, WALL_THICKNESS };