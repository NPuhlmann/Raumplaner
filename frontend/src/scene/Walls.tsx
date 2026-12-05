import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useStore, snap, snapEndpoint } from '../store';
import { getOrbitControls } from './orbitControls';
import { endFurnDrag, isFurnDragging, moveFurnDrag } from './Furniture';
import { endDoorDrag, isDoorDragging, moveDoorDrag } from './DoorsDimensions';
import type { Vec2, Wall } from '../types';

const WALL_HEIGHT = 2.5;
const WALL_THICKNESS = 0.1;
const HANDLE_SIZE = 0.18;

export function Walls() {
  const walls = useStore((s) => s.walls);
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);

  return (
    <group>
      <CaptureBridge />
      {walls.map((w) => (
        <WallMesh
          key={w.id}
          wall={w}
          selected={selectedId === w.id}
          interactive={tool === 'select'}
          onSelect={() => setSelected(w.id)}
        />
      ))}
    </group>
  );
}

/**
 * Invisible full-viewport plane that receives ALL pointer events while a
 * wall or endpoint drag is active (r3f routes events to the capture target).
 * This is the only reliable way to keep drag moves flowing after the
 * pointer leaves the dragged mesh.
 */
function CaptureBridge() {
  const active = useStore((s) => s.dragActive);
  const hit = useRef(new THREE.Vector3());
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  useEffect(() => {
    if (!active) return;
    // Safety net: a pointerup/lostpointercapture that never reaches the
    // canvas (released outside the window, OS gesture, etc.) must not leave
    // the wall stuck to the cursor.
    const onUp = () => {
      endWallDrag();
      endFurnDrag();
      endDoorDrag();
    };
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
        if (!wallDrag && !isFurnDragging() && !isDoorDragging()) return;
        e.stopPropagation();
        if (!e.ray.intersectPlane(plane.current, hit.current)) return;
        if (wallDrag) onWallDragMove(hit.current.x, hit.current.z);
        else if (isFurnDragging()) moveFurnDrag(hit.current.x, hit.current.z);
        else moveDoorDrag(hit.current.x, hit.current.z);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        endWallDrag();
        endFurnDrag();
        endDoorDrag();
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
  onSelect: () => void;
}) {
  const len = Math.hypot(wall.b.x - wall.a.x, wall.b.z - wall.a.z);
  const color = selected ? '#4f9cf9' : '#333333';
  const angle = Math.atan2(wall.b.z - wall.a.z, wall.b.x - wall.a.x);
  const cx = (wall.a.x + wall.b.x) / 2;
  const cz = (wall.a.z + wall.b.z) / 2;

  return (
    <group>
      {len > 0.01 && (
        <mesh
          position={[cx, WALL_HEIGHT / 2, cz]}
          rotation={[0, -angle, 0]}
          onClick={interactive ? (e) => { e.stopPropagation(); onSelect(); } : undefined}
          onPointerDown={interactive ? (e) => startWallDrag(e, wall) : undefined}

          castShadow
          receiveShadow
        >
          <boxGeometry args={[len, WALL_HEIGHT, WALL_THICKNESS]} />
          <meshStandardMaterial color={color} />
        </mesh>
      )}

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
    const controls = getOrbitControls();
    if (controls) controls.enabled = false;
    useStore.getState().setDragActive(true);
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
  const onUp = (e?: ThreeEvent<PointerEvent>) => {
    if (!dragging) return;
    e?.stopPropagation();
    setDragging(false);
    useStore.getState().setDragActive(false);
    const controls = getOrbitControls();
    if (controls) controls.enabled = true;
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
  const controls = getOrbitControls();
  if (controls) controls.enabled = false;
  useStore.getState().setDragActive(true);
}

/** Apply a wall drag delta; called from the capture bridge with world coords. */
export function onWallDragMove(wx: number, wz: number) {
  if (!wallDrag) return;
  let dx = wx - wallDrag.startX;
  let dz = wz - wallDrag.startZ;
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

export function endWallDrag() {
  if (!wallDrag) return;
  wallDrag = null;
  useStore.getState().setDragActive(false);
  const controls = getOrbitControls();
  if (controls) controls.enabled = true;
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
export type { Wall };