import { useRef, useState } from 'react';
import * as THREE from 'three';
import { Edges, Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { getHtmlPortalTarget } from './htmlPortal';
import { useStore, snap } from '../store';
import { overlappingIds } from '../geometry';
import type { Furniture } from '../types';

export function FurnitureLayer() {
  const furniture = useStore((s) => s.furniture);
  const overlap = overlappingIds(furniture);
  return (
    <group>
      {furniture.map((f) => (
        <FurnitureMesh key={f.id} f={f} overlapping={overlap.has(f.id)} />
      ))}
    </group>
  );
}

function FurnitureMesh({ f, overlapping }: { f: Furniture; overlapping: boolean }) {
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);
  const update = useStore((s) => s.update);
  const snapEnabled = useStore((s) => s.snapEnabled);
  const gridSize = useStore((s) => s.gridSize);
  const selected = selectedId === f.id;

  const [dragging, setDragging] = useState(false);
  const dragOffset = useRef<{ dx: number; dz: number } | null>(null);
  // plane at floor level for drag intersection
  const dragPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hit = useRef(new THREE.Vector3());

  const edgeColor = overlapping ? '#e03030' : '#000000';

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    setSelected(f.id);
    dragOffset.current = { dx: f.x - e.point.x, dz: f.z - e.point.z };
    setDragging(true);
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging || !dragOffset.current) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(dragPlane.current, hit.current)) return;
    let x = hit.current.x + dragOffset.current.dx;
    let z = hit.current.z + dragOffset.current.dz;
    if (snapEnabled) {
      x = snap(x, gridSize);
      z = snap(z, gridSize);
    }
    update(f.id, { x, z });
  };

  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    dragOffset.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
  };

  return (
    <group position={[f.x, 0, f.z]} rotation={[0, f.rot, 0]}>
      {/* body */}
      <mesh
        position={[0, f.h / 2, 0]}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[f.w, f.h, f.d]} />
        <meshStandardMaterial color={selected ? '#7fb8f9' : kindColor(f.kind)} transparent opacity={0.92} />
        <Edges color={edgeColor} threshold={15} lineWidth={overlapping ? 2.5 : 1.5} />
      </mesh>

      {/* custom outline drawn on the floor */}
      {f.kind === 'custom' && f.outline && f.outline.length > 1 && (
        <line>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[new Float32Array(f.outline.flatMap((p) => [p.x, 0.03, p.z])), 3]} />
          </bufferGeometry>
          <lineBasicMaterial color={overlapping ? '#e03030' : '#000000'} />
        </line>
      )}

      {/* label */}
      {f.label && (
        <Html position={[0, f.h + 0.25, 0]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
          <div className={`label label-furniture ${overlapping ? 'label-overlap' : ''}`}>
            {f.label}
            <br />
            {f.w.toFixed(2)} × {f.d.toFixed(2)} × {f.h.toFixed(2)} m
          </div>
        </Html>
      )}

      {/* footprint indicator when selected */}
      {selected && (
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[f.w + 0.1, f.d + 0.1]} />
          <meshBasicMaterial color="#4f9cf9" transparent opacity={0.35} />
        </mesh>
      )}
    </group>
  );
}

function kindColor(kind: Furniture['kind']): string {
  switch (kind) {
    case 'stehlampe': return '#f2d16b';
    case 'sofa': return '#8fa8c8';
    case 'tisch': return '#b08a5a';
    case 'stuhl': return '#a8916b';
    case 'sessel': return '#9cb89a';
    case 'bett': return '#c8b8d8';
    case 'schrank': return '#9a8a7a';
    default: return '#cccccc';
  }
}