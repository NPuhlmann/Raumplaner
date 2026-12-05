import { useRef, useState } from 'react';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { getHtmlPortalTarget } from './htmlPortal';
import { useStore, snap } from '../store';
import { getOrbitControls } from './orbitControls';
import type { Door, Dimension, Wall } from '../types';

const DOOR_HEIGHT = 2.1;

export function Doors() {
  const doors = useStore((s) => s.doors);
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);

  return (
    <group>
      {doors.map((d) => (
        <DoorMesh
          key={d.id}
          door={d}
          selected={selectedId === d.id}
          interactive={tool === 'select'}
          onSelect={() => setSelected(d.id)}
        />
      ))}
    </group>
  );
}

function DoorMesh({ door: d, selected, interactive, onSelect }: {
  door: Door;
  selected: boolean;
  interactive: boolean;
  onSelect: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hit = useRef(new THREE.Vector3());
  const dragOffset = useRef<{ dx: number; dz: number } | null>(null);
  const snapEnabled = useStore((s) => s.snapEnabled);
  const gridSize = useStore((s) => s.gridSize);
  const update = useStore((s) => s.update);

  const color = selected ? '#4f9cf9' : '#c88a3c';
  const w = d.width;

  // geometry in local space: hinge at one end of the segment, leaf swings
  const hingeAtStart = d.hinge === 'start';
  const hx = hingeAtStart ? -w / 2 : w / 2; // hinge x in local coords
  const leafDir = hingeAtStart ? 1 : -1; // leaf extends from hinge toward other end

  // door leaf shown at 90° open (perpendicular to the doorway), swing side
  // determines which way it opens
  const leafAngle = d.swing * (Math.PI / 2); // around hinge

  // swing arc on the floor (quarter circle from closed to open)
  const arcPts: [number, number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (leafAngle * i) / 16;
    // leaf direction rotated from the closed position (along leafDir * X)
    const dx = Math.cos(a) * w * leafDir;
    const dz = Math.sin(a) * w * leafDir * d.swing;
    arcPts.push([hx + dx, 0.02, dz]);
  }

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onSelect();
    if (!interactive) return;
    dragOffset.current = { dx: d.x - e.point.x, dz: d.z - e.point.z };
    setDragging(true);
    (e.nativeEvent.target as Element)?.setPointerCapture?.(e.nativeEvent.pointerId);
    const controls = getOrbitControls();
    if (controls) controls.enabled = false;
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect();
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging || !dragOffset.current) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(plane.current, hit.current)) return;
    let x = hit.current.x + dragOffset.current.dx;
    let z = hit.current.z + dragOffset.current.dz;
    if (snapEnabled) {
      x = snap(x, gridSize);
      z = snap(z, gridSize);
    }
    update(d.id, { x, z });
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    dragOffset.current = null;
    (e.nativeEvent.target as Element)?.releasePointerCapture?.(e.nativeEvent.pointerId);
    const controls = getOrbitControls();
    if (controls) controls.enabled = true;
  };

  return (
    <group position={[d.x, 0, d.z]} rotation={[0, -d.rot, 0]}>
      {/* door frame segment (thin, full height, marks the opening) */}
      <mesh
        position={[0, DOOR_HEIGHT / 2, 0]}
        onClick={onClick}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
      >
        <boxGeometry args={[w, DOOR_HEIGHT, 0.06]} />
        <meshStandardMaterial color={color} transparent opacity={0.35} />
      </mesh>

      {/* door leaf at 90° open, hinged at one end */}
      <mesh
        position={[
          hx + Math.cos(leafAngle) * (w / 2) * leafDir,
          DOOR_HEIGHT / 2,
          Math.sin(leafAngle) * (w / 2) * leafDir * d.swing,
        ]}
        rotation={[0, -leafAngle * leafDir * d.swing, 0]}
        onClick={onClick}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
      >
        <boxGeometry args={[w, DOOR_HEIGHT, 0.05]} />
        <meshStandardMaterial color={color} transparent opacity={0.9} />
      </mesh>

      {/* swing arc */}
      <Line points={arcPts} color={color} lineWidth={1.5} />

      <Html position={[0, DOOR_HEIGHT + 0.15, 0]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
        <div className="label label-door">{w.toFixed(2)} m</div>
      </Html>
    </group>
  );
}

/** Ghost door segment while placing a door (two clicks). */
export function PendingDoor() {
  const pending = useStore((s) => s.pendingDoor);
  const hoverPoint = useStore((s) => s.hoverPoint);
  const snapEnabled = useStore((s) => s.snapEnabled);
  const gridSize = useStore((s) => s.gridSize);
  if (!pending) return null;
  const b = hoverPoint ?? pending.a;
  const bx = snapEnabled ? snap(b.x, gridSize) : b.x;
  const bz = snapEnabled ? snap(b.z, gridSize) : b.z;
  const len = Math.hypot(bx - pending.a.x, bz - pending.a.z);
  const angle = Math.atan2(bz - pending.a.z, bx - pending.a.x);
  if (len < 0.01) return null;
  return (
    <mesh
      position={[(pending.a.x + bx) / 2, DOOR_HEIGHT / 2, (pending.a.z + bz) / 2]}
      rotation={[0, -angle, 0]}
    >
      <boxGeometry args={[len, DOOR_HEIGHT, 0.06]} />
      <meshStandardMaterial color="#c88a3c" transparent opacity={0.5} />
    </mesh>
  );
}

export function Dimensions() {
  const dimensions = useStore((s) => s.dimensions);
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);

  return (
    <group>
      {dimensions.map((dim) => {
        const len = Math.hypot(dim.to.x - dim.from.x, dim.to.z - dim.from.z);
        // perpendicular offset direction
        const nx = len === 0 ? 0 : -(dim.to.z - dim.from.z) / len;
        const nz = len === 0 ? 0 : (dim.to.x - dim.from.x) / len;
        const p1 = { x: dim.from.x + nx * dim.offset, z: dim.from.z + nz * dim.offset };
        const p2 = { x: dim.to.x + nx * dim.offset, z: dim.to.z + nz * dim.offset };
        const mid = { x: (p1.x + p2.x) / 2, z: (p1.z + p2.z) / 2 };
        const selected = selectedId === dim.id;
        const color = selected ? '#4f9cf9' : '#e05a5a';
        const tick = 0.12;

        return (
          <group key={dim.id}>
            {/* extension lines */}
            <Line points={[[dim.from.x, 0.02, dim.from.z], [p1.x, 0.02, p1.z]]} color={color} lineWidth={1} dashed dashSize={0.08} gapSize={0.05} />
            <Line points={[[dim.to.x, 0.02, dim.to.z], [p2.x, 0.02, p2.z]]} color={color} lineWidth={1} dashed dashSize={0.08} gapSize={0.05} />
            {/* main line + ticks */}
            <Line points={[[p1.x, 0.02, p1.z], [p2.x, 0.02, p2.z]]} color={color} lineWidth={2} onClick={tool === 'select' ? (e) => { e.stopPropagation(); setSelected(dim.id); } : undefined} />
            <Line points={[[p1.x - nx * tick, 0.02, p1.z - nz * tick], [p1.x + nx * tick, 0.02, p1.z + nz * tick]]} color={color} lineWidth={2} />
            <Line points={[[p2.x - nx * tick, 0.02, p2.z - nz * tick], [p2.x + nx * tick, 0.02, p2.z + nz * tick]]} color={color} lineWidth={2} />
            <Html position={[mid.x, 0.1, mid.z]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
              <div className="label label-dim">{dim.label}</div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

/** Wall length labels shown while the wall tool is active. */
export function WallLabels() {
  const walls = useStore((s) => s.walls);
  const tool = useStore((s) => s.tool);
  if (tool === 'select') return null;
  return (
    <group>
      {walls.map((w: Wall) => {
        const len = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z);
        return (
          <Html key={w.id} position={[(w.a.x + w.b.x) / 2, 2.6, (w.a.z + w.b.z) / 2]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
            <div className="label label-dim">{len.toFixed(2)} m</div>
          </Html>
        );
      })}
    </group>
  );
}

export type { Door, Dimension };