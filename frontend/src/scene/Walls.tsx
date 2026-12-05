import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import { useStore, snap } from '../store';
import type { Wall } from '../types';

const WALL_HEIGHT = 2.5;
const WALL_THICKNESS = 0.1;

export function Walls() {
  const walls = useStore((s) => s.walls);
  const doors = useStore((s) => s.doors);
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);

  return (
    <group>
      {walls.map((w) => (
        <WallMesh key={w.id} wall={w} doorT={doors.filter((d) => d.kind === 'wall' && d.wallId === w.id)} selected={selectedId === w.id} clickable={tool === 'select'} onSelect={() => setSelected(w.id)} />
      ))}
    </group>
  );
}

function WallMesh({ wall, doorT, selected, clickable, onSelect }: {
  wall: Wall;
  doorT: { t: number; width: number; id: string }[];
  selected: boolean;
  clickable: boolean;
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
            onClick={clickable ? (e) => { e.stopPropagation(); onSelect(); } : undefined}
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
    </group>
  );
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