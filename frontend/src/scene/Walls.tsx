import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useStore, snap } from '../store';
import { obbCorners, rotationPivot, wallPoints } from '../geometry';
import { DRAG_DELTA_PX, endDrag, isDragging, moveDrag, startGroupDrag, startPointDrag, startRotateDrag } from './drag';
import type { Vec2, Wall } from '../types';

const WALL_HEIGHT = 2.5;
const WALL_THICKNESS = 0.1;
const HANDLE_SIZE = 0.18;
const KINK_HANDLE_SIZE = 0.13;
const MID_HANDLE_SIZE = 0.09;

export function Walls() {
  const walls = useStore((s) => s.walls);
  const selectedIds = useStore((s) => s.selectedIds);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);
  const toggleSelected = useStore((s) => s.toggleSelected);

  return (
    <group>
      <CaptureBridge />
      {walls.map((w) => (
        <WallMesh
          key={w.id}
          wall={w}
          selected={selectedIds.includes(w.id)}
          interactive={tool === 'select'}
          onSelect={(e) => {
            if (e.shiftKey) toggleSelected(w.id);
            else setSelected(w.id);
          }}
        />
      ))}
    </group>
  );
}

/**
 * Rotation handle, Excalidraw-style: a small sphere above the rotation pivot,
 * connected by a dashed leader line to the floor. The pivot is the object's
 * own center for a single selection, the centroid of all selected objects for
 * multiple ones. Dragging the sphere rotates the whole selection rigidly.
 */
export function RotateHandle() {
  const selectedIds = useStore((s) => s.selectedIds);
  const tool = useStore((s) => s.tool);
  const walls = useStore((s) => s.walls);
  const doors = useStore((s) => s.doors);
  const furniture = useStore((s) => s.furniture);
  if (tool !== 'select' || selectedIds.length < 1) return null;
  const pivot = rotationPivot(selectedIds, { walls, doors, furniture });
  if (!pivot) return null;

  // knob sits on the bounding circle of the selection (pivot -> farthest
  // object + margin), so a grab always has a well-defined angle around the
  // pivot — a knob exactly on the pivot could only be dragged radially.
  let radius = 0.8;
  const reach = (x: number, z: number) => {
    radius = Math.max(radius, Math.hypot(x - pivot.x, z - pivot.z) + 0.4);
  };
  for (const id of selectedIds) {
    const f = furniture.find((x) => x.id === id);
    if (f) { for (const c of obbCorners(f)) reach(c.x, c.z); continue; }
    const d = doors.find((x) => x.id === id);
    if (d) { reach(d.x, d.z); continue; }
    const w = walls.find((x) => x.id === id);
    if (w) for (const p of wallPoints(w)) reach(p.x, p.z);
  }

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    startRotateDrag(selectedIds, e.point.x, e.point.z);
  };

  const KNOB_H = 1.4;
  return (
    <group position={[pivot.x, 0, pivot.z]}>
      {/* grabbable knob at the selection's bounding radius, lifted above the
          floor so it is never occluded by the furniture */}
      <mesh position={[radius, KNOB_H, 0]} onPointerDown={onDown}>
        <sphereGeometry args={[0.16, 20, 16]} />
        <meshStandardMaterial color="#4f9cf9" />
      </mesh>
      {/* leader line from the floor pivot out to the knob */}
      <Line points={[[0, 0.02, 0], [radius, KNOB_H, 0]]} color="#4f9cf9" lineWidth={1} dashed dashSize={0.08} gapSize={0.06} />
      {/* visual ring on the floor around the pivot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.22, 0.25, 40]} />
        <meshBasicMaterial color="#4f9cf9" transparent opacity={0.7} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/**
 * Invisible full-viewport plane that receives ALL pointer events while any
 * drag is active (r3f routes events to the capture target). This is the only
 * reliable way to keep drag moves flowing after the pointer leaves the
 * dragged mesh.
 */
function CaptureBridge() {
  const active = useStore((s) => s.dragActive);
  const hit = useRef(new THREE.Vector3());
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  useEffect(() => {
    if (!active) return;
    // Safety net: a pointerup/lostpointercapture that never reaches the
    // canvas (released outside the window, OS gesture, etc.) must not leave
    // the drag stuck to the cursor.
    const onUp = () => endDrag();
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [active]);
  if (!active) return null;

  return (
    <mesh
      position={[0, 0.05, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerMove={(e) => {
        if (!isDragging()) return;
        e.stopPropagation();
        if (!e.ray.intersectPlane(plane.current, hit.current)) return;
        moveDrag(hit.current.x, hit.current.z);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        endDrag();
      }}
    >
      <planeGeometry args={[400, 400]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  );
}

function WallMesh({ wall, selected, interactive, onSelect }: {
  wall: Wall;
  selected: boolean;
  interactive: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const pts = wallPoints(wall);
  const color = selected ? '#4f9cf9' : '#333333';

  const onSegClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive) return;
    e.stopPropagation();
    if ((e.delta ?? 0) > DRAG_DELTA_PX) return; // was a drag, not a click
    onSelect(e);
  };
  const onSegDown = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    if (!e.shiftKey) startGroupDrag(wall.id, e.point.x, e.point.z, e.shiftKey);
  };

  return (
    <group>
      {pts.slice(0, -1).map((p, i) => {
        const q = pts[i + 1];
        const len = Math.hypot(q.x - p.x, q.z - p.z);
        if (len <= 0.01) return null;
        const angle = Math.atan2(q.z - p.z, q.x - p.x);
        return (
          <mesh
            key={i}
            position={[(p.x + q.x) / 2, WALL_HEIGHT / 2, (p.z + q.z) / 2]}
            rotation={[0, -angle, 0]}
            onClick={onSegClick}
            onPointerDown={onSegDown}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[len, WALL_HEIGHT, WALL_THICKNESS]} />
            <meshStandardMaterial color={color} />
          </mesh>
        );
      })}

      {/* selection highlight along the whole polyline */}
      {selected && (
        <Line
          points={pts.map((p) => [p.x, 0.02, p.z] as [number, number, number])}
          color="#4f9cf9"
          lineWidth={3}
        />
      )}

      {/* handles (only while selected in select mode) */}
      {selected && interactive && (
        <>
          <PointHandle point={wall.a} which="a" wallId={wall.id} kind="end" />
          <PointHandle point={wall.b} which="b" wallId={wall.id} kind="end" />
          {(wall.points ?? []).map((p, i) => (
            <PointHandle key={`kink-${i}`} point={p} which={i} wallId={wall.id} kind="kink" />
          ))}
          {pts.slice(0, -1).map((p, i) => {
            const q = pts[i + 1];
            const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
            return <MidHandle key={`mid-${i}`} mid={mid} segIndex={i} wall={wall} />;
          })}
        </>
      )}
    </group>
  );
}

/** Draggable handle at a wall endpoint ('a'/'b') or an interior kink point (index). */
function PointHandle({ point, which, wallId, kind }: {
  point: Vec2;
  which: 'a' | 'b' | number;
  wallId: string;
  kind: 'end' | 'kink';
}) {
  const updateWall = useStore((s) => s.updateWall);

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    startPointDrag(wallId, which, e.point.x, e.point.z);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => e.stopPropagation();
  const onDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (kind !== 'kink') return;
    e.stopPropagation();
    const w = useStore.getState().walls.find((x) => x.id === wallId);
    if (!w || !w.points) return;
    const pts = w.points.filter((_, i) => i !== which);
    updateWall(wallId, { points: pts.length ? pts : undefined });
  };

  const size = kind === 'end' ? HANDLE_SIZE : KINK_HANDLE_SIZE;
  const color = kind === 'end' ? '#4f9cf9' : '#e08a2b';
  return (
    <mesh
      position={[point.x, WALL_HEIGHT + 0.2, point.z]}
      onPointerDown={onDown}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      userData={{ hint: kind === 'kink' ? 'Knick ziehen; Doppelklick entfernt ihn' : 'Endpunkt ziehen' }}
    >
      <sphereGeometry args={[size, 16, 16]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

/** Small handle at a segment midpoint: dragging it in inserts a kink there. */
function MidHandle({ mid, segIndex, wall }: { mid: Vec2; segIndex: number; wall: Wall }) {
  const updateWall = useStore((s) => s.updateWall);

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    // insert a new interior point at the segment midpoint, then drag it
    const interior = (wall.points ?? []).slice();
    interior.splice(segIndex, 0, { ...mid });
    updateWall(wall.id, { points: interior });
    startPointDrag(wall.id, segIndex, e.point.x, e.point.z);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => e.stopPropagation();

  return (
    <mesh
      position={[mid.x, WALL_HEIGHT + 0.2, mid.z]}
      onPointerDown={onDown}
      onClick={onClick}
    >
      <boxGeometry args={[MID_HANDLE_SIZE * 1.6, MID_HANDLE_SIZE * 1.6, MID_HANDLE_SIZE * 1.6]} />
      <meshStandardMaterial color="#8ec5ff" transparent opacity={0.9} />
    </mesh>
  );
}

/** Ghost wall preview while drawing (click-click or press-drag-release). */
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
  if (len < 0.01) return null;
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
export type { Wall };
