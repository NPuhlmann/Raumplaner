import { Html, Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { getHtmlPortalTarget } from './htmlPortal';
import { useStore } from '../store';
import { wallPoints } from '../geometry';
import { segmentMeshRotY, planRotToMeshY } from '../orientation';
import { DRAG_DELTA_PX, startGroupDrag } from './drag';
import type { Door, Dimension, Wall } from '../types';

const DOOR_HEIGHT = 2.1;

export function Doors() {
  const doors = useStore((s) => s.doors);
  const selectedIds = useStore((s) => s.selectedIds);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);
  const toggleSelected = useStore((s) => s.toggleSelected);

  return (
    <group>
      {doors.map((d) => (
        <DoorMesh
          key={d.id}
          door={d}
          selected={selectedIds.includes(d.id)}
          interactive={tool === 'select'}
          onSelect={(e) => {
            if (e.shiftKey) toggleSelected(d.id);
            else setSelected(d.id);
          }}
        />
      ))}
    </group>
  );
}

function DoorMesh({ door: d, selected, interactive, onSelect }: {
  door: Door;
  selected: boolean;
  interactive: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const showLabels = useStore((s) => s.showLabels);
  const color = selected ? '#4f9cf9' : '#c88a3c';
  const w = d.width;

  // geometry in local space: hinge at one end of the segment, leaf swings
  const hingeAtStart = d.hinge === 'start';
  const hx = hingeAtStart ? -w / 2 : w / 2; // hinge x in local coords
  const leafDir = hingeAtStart ? 1 : -1; // leaf extends from hinge toward other end

  // door leaf shown at 90° open (perpendicular to the doorway); the swing
  // side picks which of the two perpendicular directions it opens toward.
  // Closed leaf points from the hinge toward the other segment end:
  // direction (leafDir, 0); opening rotates it by -swing·90° around Y.
  const openX = leafDir * d.swing; // local x-component of the open leaf direction
  const openZ = -leafDir; // local z-component (same for both swing sides)
  const leafAngle = Math.atan2(openZ, openX); // Y-rotation of the open leaf

  // swing arc on the floor (quarter circle from closed to open)
  const arcPts: [number, number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (leafAngle * i) / 16;
    // leaf direction rotated from the closed position (along leafDir * X)
    const dx = Math.cos(a) * w * leafDir;
    const dz = Math.sin(a) * w * leafDir;
    arcPts.push([hx + dx, 0.02, dz]);
  }

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (!interactive || e.shiftKey) return;
    startGroupDrag(d.id, e.point.x, e.point.z, e.shiftKey);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if ((e.delta ?? 0) > DRAG_DELTA_PX) return; // was a drag, not a click
    onSelect(e);
  };

  return (
    <group position={[d.x, 0, d.z]} rotation={[0, planRotToMeshY(d.rot), 0]}>
      {/* door frame segment (thin, full height, marks the opening) */}
      <mesh
        position={[0, DOOR_HEIGHT / 2, 0]}
        onClick={onClick}
        onPointerDown={onDown}
      >
        <boxGeometry args={[w, DOOR_HEIGHT, 0.06]} />
        <meshStandardMaterial color={color} transparent opacity={0.35} />
      </mesh>

      {/* door leaf at 90° open, hinged at one end */}
      <mesh
        position={[
          hx + openX * (w / 2),
          DOOR_HEIGHT / 2,
          openZ * (w / 2),
        ]}
        rotation={[0, planRotToMeshY(leafAngle), 0]}
        onClick={onClick}
        onPointerDown={onDown}
      >
        <boxGeometry args={[w, DOOR_HEIGHT, 0.05]} />
        <meshStandardMaterial color={color} transparent opacity={0.9} />
      </mesh>

      {/* swing arc */}
      <Line points={arcPts} color={color} lineWidth={1.5} />

      {showLabels && (
        <Html position={[0, DOOR_HEIGHT + 0.15, 0]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
          <div className="label label-door">{w.toFixed(2)} m</div>
        </Html>
      )}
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
  if (len < 0.01) return null;
  return (
    <mesh
      position={[(pending.a.x + bx) / 2, DOOR_HEIGHT / 2, (pending.a.z + bz) / 2]}
      rotation={[0, segmentMeshRotY(pending.a, { x: bx, z: bz }), 0]}
    >
      <boxGeometry args={[len, DOOR_HEIGHT, 0.06]} />
      <meshStandardMaterial color="#c88a3c" transparent opacity={0.5} />
    </mesh>
  );
}

export function Dimensions() {
  const dimensions = useStore((s) => s.dimensions);
  const showLabels = useStore((s) => s.showLabels);
  const selectedIds = useStore((s) => s.selectedIds);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);
  const toggleSelected = useStore((s) => s.toggleSelected);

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
        const selected = selectedIds.includes(dim.id);
        const color = selected ? '#4f9cf9' : '#e05a5a';
        const tick = 0.12;

        const onLineClick = (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if ((e.delta ?? 0) > DRAG_DELTA_PX) return;
          if (e.shiftKey) toggleSelected(dim.id);
          else setSelected(dim.id);
        };

        return (
          <group key={dim.id}>
            {/* extension lines */}
            <Line points={[[dim.from.x, 0.02, dim.from.z], [p1.x, 0.02, p1.z]]} color={color} lineWidth={1} dashed dashSize={0.08} gapSize={0.05} />
            <Line points={[[dim.to.x, 0.02, dim.to.z], [p2.x, 0.02, p2.z]]} color={color} lineWidth={1} dashed dashSize={0.08} gapSize={0.05} />
            {/* main line + ticks */}
            <Line
              points={[[p1.x, 0.02, p1.z], [p2.x, 0.02, p2.z]]}
              color={color}
              lineWidth={2}
              onClick={tool === 'select' ? onLineClick : undefined}
              onPointerDown={tool === 'select' ? (e) => e.stopPropagation() : undefined}
            />
            <Line points={[[p1.x - nx * tick, 0.02, p1.z - nz * tick], [p1.x + nx * tick, 0.02, p1.z + nz * tick]]} color={color} lineWidth={2} />
            <Line points={[[p2.x - nx * tick, 0.02, p2.z - nz * tick], [p2.x + nx * tick, 0.02, p2.z + nz * tick]]} color={color} lineWidth={2} />
            {showLabels && (
              <Html position={[mid.x, 0.1, mid.z]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
                <div className="label label-dim">{dim.label}</div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Wall segment length labels shown while a drawing tool is active. */
export function WallLabels() {
  const walls = useStore((s) => s.walls);
  const tool = useStore((s) => s.tool);
  const showLabels = useStore((s) => s.showLabels);
  if (tool === 'select' || !showLabels) return null;
  return (
    <group>
      {walls.map((w: Wall) => {
        const pts = wallPoints(w);
        return pts.slice(0, -1).map((p, i) => {
          const q = pts[i + 1];
          const len = Math.hypot(q.x - p.x, q.z - p.z);
          return (
            <Html key={`${w.id}-${i}`} position={[(p.x + q.x) / 2, 2.6, (p.z + q.z) / 2]} center distanceFactor={10} wrapperClass="label-wrapper" portal={getHtmlPortalTarget()}>
              <div className="label label-dim">{len.toFixed(2)} m</div>
            </Html>
          );
        });
      })}
    </group>
  );
}

export type { Door, Dimension };
