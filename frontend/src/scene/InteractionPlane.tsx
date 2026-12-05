import { useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { Grid, Line, OrbitControls } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useStore, snap, snapEndpoint } from '../store';
import { closestOnSegment } from '../geometry';
import type { Vec2 } from '../types';

/**
 * Invisible floor plane that captures pointer interactions for all tools.
 * Everything (walls, doors, dimensions) is placed by clicking this plane.
 */
export function InteractionPlane() {
  const tool = useStore((s) => s.tool);
  const snapEnabled = useStore((s) => s.snapEnabled);
  const gridSize = useStore((s) => s.gridSize);
  const walls = useStore((s) => s.walls);
  const pendingWall = useStore((s) => s.pendingWall);
  const pendingDim = useStore((s) => s.pendingDim);
  const addCustomPoint = useStore((s) => s.addCustomPoint);
  const addWall = useStore((s) => s.addWall);
  const setPendingWall = useStore((s) => s.setPendingWall);
  const setPendingDoorWall = useStore((s) => s.setPendingDoorWall);
  const addDoor = useStore((s) => s.addDoor);
  const setPendingDim = useStore((s) => s.setPendingDim);
  const addDimension = useStore((s) => s.addDimension);
  const setSelected = useStore((s) => s.setSelected);
  const setHoverPoint = useStore((s) => s.setHoverPoint);

  const snapPt = useCallback(
    (p: Vec2): Vec2 => (snapEnabled ? { x: snap(p.x, gridSize), z: snap(p.z, gridSize) } : p),
    [snapEnabled, gridSize]
  );

  const onClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const raw = { x: e.point.x, z: e.point.z };
      if (tool === 'wall') {
        if (!pendingWall) {
          const p = snapEndpoint(snapPt(raw));
          setPendingWall({ a: p, b: p });
        } else {
          const b = snapEndpoint(snapPt(raw));
          if (Math.hypot(b.x - pendingWall.a.x, b.z - pendingWall.a.z) > 0.05) {
            addWall(pendingWall.a, b);
          } else {
            setPendingWall(null);
          }
        }
        return;
      }
      if (tool === 'door') {
        // find closest wall within 0.5 m
        let best: { wallId: string; t: number; distance: number } | null = null;
        for (const w of walls) {
          const c = closestOnSegment(raw, w.a, w.b);
          if (!best || c.distance < best.distance) best = { wallId: w.id, t: c.t, distance: c.distance };
        }
        if (best && best.distance < 0.5) {
          const len = walls.find((w) => w.id === best!.wallId)!;
          const wallLen = Math.hypot(len.b.x - len.a.x, len.b.z - len.a.z);
          const t = Math.max(0.5, Math.min(wallLen - 0.5, best.t));
          addDoor('wall', best.wallId, t, 0.9);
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
        setSelected(null);
      }
    },
    [tool, pendingWall, pendingDim, walls, snapPt, setPendingWall, addWall, addCustomPoint, setPendingDoorWall, addDoor, setPendingDim, addDimension, setSelected]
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
      {hover && (tool === 'wall' || tool === 'door' || tool === 'dimension' || tool === 'custom') && (
        <mesh position={[hover.x, 0.03, hover.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.06, 24]} />
          <meshBasicMaterial color="#4f9cf9" />
        </mesh>
      )}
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