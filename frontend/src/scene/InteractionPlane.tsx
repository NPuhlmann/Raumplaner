import { useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { Grid, Line, OrbitControls } from '@react-three/drei';
import { setOrbitControls } from './orbitControls';
import type { ThreeEvent } from '@react-three/fiber';
import { furnitureDefaults, useStore } from '../store';
import { dockEndpoint, policyFrom, snapPoint, wallEnds } from '../snap';
import { closestOnWalls, normalizeRect } from '../geometry';
import { consumeClickSuppressed, startRubber, startWallDraw } from './drag';
import type { Furniture, Vec2 } from '../types';

/**
 * Invisible floor plane that captures pointer interactions for all tools.
 * Everything (walls, doors, dimensions) is placed by clicking this plane.
 */
export function InteractionPlane() {
  const tool = useStore((s) => s.tool);
  const walls = useStore((s) => s.walls);
  const pendingDim = useStore((s) => s.pendingDim);
  const pendingDoor = useStore((s) => s.pendingDoor);
  const setPendingDoor = useStore((s) => s.setPendingDoor);
  const addDoor = useStore((s) => s.addDoor);
  const addCustomPoint = useStore((s) => s.addCustomPoint);
  const setPendingDim = useStore((s) => s.setPendingDim);
  const addDimension = useStore((s) => s.addDimension);
  const setSelected = useStore((s) => s.setSelected);
  const setHoverPoint = useStore((s) => s.setHoverPoint);
  const addDoorAt = useStore((s) => s.addDoorAt);
  const addFurniture = useStore((s) => s.addFurniture);
  const pendingFurnitureKind = useStore((s) => s.pendingFurnitureKind);

  // Snap-Policy hier aus dem Store ableiten; die Module selbst (snap.ts) bleiben pure
  const snapPt = useCallback(
    (p: Vec2): Vec2 => snapPoint(p, policyFrom(useStore.getState())),
    []
  );
  const dock = useCallback(
    (p: Vec2): Vec2 => dockEndpoint(p, wallEnds(useStore.getState().walls)),
    []
  );

  // Press-drag on the floor: draw a wall (wall tool) or a rubber-band
  // selection (select tool). Plain clicks are handled when the drag ends
  // with no movement (see drag.ts endDrag) and in onClick below.
  const onPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0) return; // right/middle button stays with OrbitControls (pan/zoom)
      if (tool === 'wall') {
        e.stopPropagation();
        startWallDraw(e.point.x, e.point.z);
      } else if (tool === 'select') {
        e.stopPropagation();
        startRubber(e.point.x, e.point.z, e.shiftKey);
      }
    },
    [tool]
  );

  const onClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const raw = { x: e.point.x, z: e.point.z };
      if (tool === 'wall') {
        // handled by the pointerdown/drag flow (startWallDraw/endDrag)
        return;
      }
      if (tool === 'door') {
        // click near a wall (<= 0.5 m): insert a door right there, aligned
        // with the wall; otherwise fall back to the two-click segment flow
        if (!pendingDoor) {
          const hit = closestOnWalls(raw, walls, 0.5);
          if (hit) {
            const width = Math.min(0.9, Math.max(0.4, hit.segLen));
            addDoorAt(hit.point, hit.angle, width);
            return;
          }
          const p = dock(snapPt(raw));
          setPendingDoor({ a: p, b: p });
          return;
        }
        const p = dock(snapPt(raw));
        if (Math.hypot(p.x - pendingDoor.a.x, p.z - pendingDoor.a.z) > 0.3) {
          addDoor(pendingDoor.a, p);
        } else {
          setPendingDoor(null);
        }
        return;
      }
      if (tool === 'furniture') {
        // a furniture kind is armed: drop it exactly where the cursor is
        if (pendingFurnitureKind && pendingFurnitureKind !== 'custom') {
          const p = snapPt(raw);
          const d = furnitureDefaults(pendingFurnitureKind);
          addFurniture({ kind: pendingFurnitureKind, x: p.x, z: p.z, rot: 0, w: d.w, d: d.d, h: d.h, label: d.label });
        }
        return;
      }
      if (tool === 'custom') {
        addCustomPoint(snapPt(raw));
        return;
      }
      if (tool === 'dimension') {
        const p = snapPt(raw);
        if (!pendingDim) {
          setPendingDim(p);
        } else {
          if (Math.hypot(p.x - pendingDim.x, p.z - pendingDim.z) > 0.05) {
            const len = Math.hypot(p.x - pendingDim.x, p.z - pendingDim.z);
            addDimension(pendingDim, p, 0.35, `${len.toFixed(2)} m`);
            setPendingDim(null);
          } else {
            setPendingDim(null);
          }
        }
        return;
      }
      if (tool === 'select') {
        // a rubber-band drag just ended -> keep its result; only a plain
        // click on empty floor clears the selection
        if (consumeClickSuppressed()) return;
        setSelected(null);
      }
    },
    [tool, pendingDim, pendingDoor, walls, snapPt, dock, addCustomPoint, setPendingDoor, addDoor, addDoorAt, setPendingDim, addDimension, setSelected, addFurniture, pendingFurnitureKind]
  );

  const onPointerMove = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      setHoverPoint(snapPt({ x: e.point.x, z: e.point.z }));
    },
    [snapPt, setHoverPoint]
  );

  // snap marker
  const hover = useStore((s) => s.hoverPoint);

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, 0]}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        receiveShadow
      >
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#f5f2ec" />
      </mesh>
      <Grid
        position={[0, 0, 0]}
        args={[60, 60]}
        cellSize={0.5}
        cellColor="#cccccc"
        cellThickness={0.6}
        sectionSize={5}
        sectionColor="#aaaaaa"
        sectionThickness={1}
        fadeDistance={60}
        infiniteGrid
      />
      {/* hover marker */}
      {hover && (tool === 'wall' || tool === 'door' || tool === 'dimension' || tool === 'custom' || (tool === 'furniture' && !pendingFurnitureKind)) && (
        <mesh position={[hover.x, 0.03, hover.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.06, 24]} />
          <meshBasicMaterial color="#4f9cf9" />
        </mesh>
      )}
      {/* furniture ghost: follows the cursor while a kind is armed */}
      {tool === 'furniture' && pendingFurnitureKind && pendingFurnitureKind !== 'custom' && <FurnitureGhost kind={pendingFurnitureKind} />}
    </group>
  );
}

/** Translucent preview of the armed furniture kind, centered on the hover point. */
function FurnitureGhost({ kind }: { kind: Exclude<Furniture['kind'], 'custom'> }) {
  const hover = useStore((s) => s.hoverPoint);
  if (!hover) return null;
  const d = furnitureDefaults(kind);
  return (
    <group position={[hover.x, 0, hover.z]}>
      <mesh position={[0, d.h / 2, 0]}>
        <boxGeometry args={[d.w, d.h, d.d]} />
        <meshBasicMaterial color="#4f9cf9" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[d.w + 0.1, d.d + 0.1]} />
        <meshBasicMaterial color="#4f9cf9" transparent opacity={0.25} />
      </mesh>
    </group>
  );
}

/** Ghost polyline for the custom shape outline being drawn. */
export function PendingCustomOutline() {
  const points = useStore((s) => s.customPoints);
  const hover = useStore((s) => s.hoverPoint);
  if (points.length === 0) return null;
  const all = hover ? [...points, hover] : points;
  return (
    <group>
      {all.length > 1 && (
        <Line points={all.map((p) => [p.x, 0.03, p.z] as [number, number, number])} color="#4f9cf9" lineWidth={2} />
      )}
      {points.map((p, i) => (
        <mesh key={i} position={[p.x, 0.03, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.05, 16]} />
          <meshBasicMaterial color="#4f9cf9" />
        </mesh>
      ))}
    </group>
  );
}

/** Rubber-band selection rectangle on the floor (world XZ). */
export function RubberBand() {
  const rect = useStore((s) => s.rubberRect);
  if (!rect) return null;
  const r = normalizeRect({ x: rect.x0, z: rect.z0 }, { x: rect.x1, z: rect.z1 });
  const w = r.maxX - r.minX;
  const h = r.maxZ - r.minZ;
  if (w < 0.01 && h < 0.01) return null;
  const corners: [number, number, number][] = [
    [r.minX, 0.025, r.minZ],
    [r.maxX, 0.025, r.minZ],
    [r.maxX, 0.025, r.maxZ],
    [r.minX, 0.025, r.maxZ],
    [r.minX, 0.025, r.minZ],
  ];
  return (
    <group>
      <Line points={corners} color="#4f9cf9" lineWidth={2} dashed dashSize={0.12} gapSize={0.08} />
      <mesh position={[(r.minX + r.maxX) / 2, 0.02, (r.minZ + r.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial color="#4f9cf9" transparent opacity={0.12} />
      </mesh>
    </group>
  );
}

/** Ghost line for the pending dimension. */
export function PendingDimension() {
  const pendingDim = useStore((s) => s.pendingDim);
  const hover = useStore((s) => s.hoverPoint);
  if (!pendingDim) return null;
  const pts: [number, number, number][] = [
    [pendingDim.x, 0.03, pendingDim.z],
    [hover?.x ?? pendingDim.x, 0.03, hover?.z ?? pendingDim.z],
  ];
  return <Line points={pts} color="#e05a5a" lineWidth={2} dashed dashSize={0.1} gapSize={0.06} />;
}

export function SceneSetup() {
  return useMemo(
    () => (
      <>
        <OrbitControls
          makeDefault
          ref={setOrbitControls}
          enableDamping
          dampingFactor={0.15}
          rotateSpeed={0.5}
          zoomSpeed={0.6}
          panSpeed={0.6}
          maxPolarAngle={Math.PI / 2.05}
          minDistance={2}
          maxDistance={45}
          target={[0, 0, 0]}
          onChange={(c: any) => {
            // keep the orbit target near the plan so the room never disappears
            const t = c?.target;
            if (!t) return;
            const max = 30;
            t.x = Math.max(-max, Math.min(max, t.x));
            t.z = Math.max(-max, Math.min(max, t.z));
            t.y = 0;
          }}
        />
        <ambientLight intensity={0.55} />
        <directionalLight
          position={[15, 25, 10]}
          intensity={1.1}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={30}
          shadow-camera-bottom={-30}
        />
      </>
    ),
    []
  );
}

export type { THREE };