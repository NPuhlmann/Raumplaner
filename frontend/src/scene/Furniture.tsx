import { Edges, Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { getHtmlPortalTarget } from './htmlPortal';
import { useStore } from '../store';
import { CORNER_SIGNS, overlappingIds } from '../geometry';
import { localToWorld, planRotToMeshY } from '../orientation';
import { DRAG_DELTA_PX, beginDrag } from './drag';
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
  const selectedIds = useStore((s) => s.selectedIds);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);
  const toggleSelected = useStore((s) => s.toggleSelected);
  const showLabels = useStore((s) => s.showLabels);
  const setHoverPoint = useStore((s) => s.setHoverPoint);
  const selected = selectedIds.includes(f.id);

  const edgeColor = overlapping ? '#e03030' : '#000000';

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (tool !== 'select' || e.button !== 0) return;
    e.stopPropagation();
    // shift+click only toggles the selection (handled in onClick); otherwise
    // start a group drag of the whole current selection
    if (!e.shiftKey) beginDrag({ kind: 'group', anchorId: f.id, px: e.point.x, pz: e.point.z, shift: e.shiftKey });
  };

  // while the furniture tool is active, clicking on top of an existing item
  // still places the new piece right there (the body meshes only swallow
  // events in select mode)
  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (tool !== 'furniture') return;
    e.stopPropagation();
    setHoverPoint({ x: e.point.x, z: e.point.z });
  };

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    if ((e.delta ?? 0) > DRAG_DELTA_PX) return; // was a drag, not a click
    // keep the inspector open on plain left click; shift+click adds/removes
    if (e.shiftKey) toggleSelected(f.id);
    else setSelected(f.id);
  };

  return (
    <group position={[f.x, 0, f.z]} rotation={[0, planRotToMeshY(f.rot), 0]}>
      {/* body */}
      <mesh
        position={[0, f.h / 2, 0]}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onClick={onClick}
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

      {/* corner resize handles: single selection only, above the body so the
          top-down raycast reaches them before the body's top face */}
      {selected && tool === 'select' && selectedIds.length === 1 && <CornerHandles f={f} />}
    </group>
  );
}

/**
 * Excalidraw-style corner handles for a single selected furniture piece:
 * dragging one scales width/depth live (opposite corner fixed, local axes,
 * shift = proportional — see beginDrag kind 'resize').
 */
function CornerHandles({ f }: { f: Furniture }) {
  return (
    <>
      {CORNER_SIGNS.map(([sx, sz], i) => {
        // Korpus-Ecken in PLAN-Koordinaten (localToWorld, orientation.ts): die
        // Griffe müssen auf den VISUELL gedrehten Ecken sitzen, nicht auf den
        // plan-mathematischen (Vorzeichen-Konvention, Issue #13).
        const corner = localToWorld((sx * f.w) / 2, (sz * f.d) / 2, f.rot, { x: 0, z: 0 });
        return (
        <mesh
          key={i}
          position={[corner.x, f.h + 0.12, corner.z]}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            beginDrag({ kind: 'resize', id: f.id, corner: i, px: e.point.x, pz: e.point.z, shift: e.shiftKey });
          }}
          onClick={(e) => e.stopPropagation()}
          userData={{ hint: 'Ecke ziehen: Breite/Tiefe skalieren (Shift: proportional)' }}
        >
          <sphereGeometry args={[0.09, 16, 16]} />
          <meshStandardMaterial color="#4f9cf9" />
        </mesh>
        );
      })}
    </>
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
