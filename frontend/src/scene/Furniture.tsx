import {} from 'react';
import { Edges, Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { getHtmlPortalTarget } from './htmlPortal';
import { getOrbitControls } from './orbitControls';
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

/* ---------- furniture drag via capture bridge (same pattern as walls) ---------- */

let furnDrag: { id: string; dx: number; dz: number } | null = null;

export function startFurnDrag(id: string, px: number, pz: number) {
  const f = useStore.getState().furniture.find((x) => x.id === id);
  if (!f) return;
  furnDrag = { id, dx: f.x - px, dz: f.z - pz };
  const controls = getOrbitControls();
  if (controls) controls.enabled = false;
  useStore.getState().setDragActive(true);
}

export function moveFurnDrag(wx: number, wz: number) {
  if (!furnDrag) return;
  const { snapEnabled, gridSize, update } = useStore.getState();
  let x = wx + furnDrag.dx;
  let z = wz + furnDrag.dz;
  if (snapEnabled) {
    x = snap(x, gridSize);
    z = snap(z, gridSize);
  }
  update(furnDrag.id, { x, z });
}

export function endFurnDrag() {
  if (!furnDrag) return;
  furnDrag = null;
  useStore.getState().setDragActive(false);
  const controls = getOrbitControls();
  if (controls) controls.enabled = true;
}

function FurnitureMesh({ f, overlapping }: { f: Furniture; overlapping: boolean }) {
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);
  const showLabels = useStore((s) => s.showLabels);
  const selected = selectedId === f.id;

  const edgeColor = overlapping ? '#e03030' : '#000000';

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    setSelected(f.id);
    startFurnDrag(f.id, e.point.x, e.point.z);
  };

  return (
    <group position={[f.x, 0, f.z]} rotation={[0, f.rot, 0]}>
      {/* body */}
      <mesh
        position={[0, f.h / 2, 0]}
        onPointerDown={onPointerDown}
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
      {f.label && showLabels && (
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
export function isFurnDragging(): boolean {
  return furnDrag !== null;
}
