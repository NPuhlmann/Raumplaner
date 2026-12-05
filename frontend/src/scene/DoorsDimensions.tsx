import { Html, Line } from '@react-three/drei';
import { useStore } from '../store';
import type { Door, Dimension, Wall } from '../types';

const DOOR_HEIGHT = 2.1;

export function Doors() {
  const doors = useStore((s) => s.doors);
  const walls = useStore((s) => s.walls);
  const selectedId = useStore((s) => s.selectedId);
  const tool = useStore((s) => s.tool);
  const setSelected = useStore((s) => s.setSelected);

  return (
    <group>
      {doors.map((d) => {
        const wall = walls.find((w) => w.id === d.wallId);
        if (!wall) return null;
        const len = Math.hypot(wall.b.x - wall.a.x, wall.b.z - wall.a.z);
        const ux = len === 0 ? 0 : (wall.b.x - wall.a.x) / len;
        const uz = len === 0 ? 0 : (wall.b.z - wall.a.z) / len;
        const px = wall.a.x + ux * d.t;
        const pz = wall.a.z + uz * d.t;
        const angle = Math.atan2(uz, ux);
        const selected = selectedId === d.id;

        // swing arc: door leaf + quarter circle
        const leafLen = Math.min(d.width, len);
        const h1 = { x: px + ux * (leafLen / 2), z: pz + uz * (leafLen / 2) };
        const arcPts: [number, number, number][] = [];
        for (let i = 0; i <= 16; i++) {
          const a = (Math.PI / 2) * (i / 16);
          // rotate (ux,uz) by 90 degrees
          const rx = -uz, rz = ux;
          arcPts.push([px + leafLen * (Math.cos(a) * ux + Math.sin(a) * rx), 0.02, pz + leafLen * (Math.cos(a) * uz + Math.sin(a) * rz)]);
        }

        return (
          <group key={d.id}>
            {/* door leaf lying in the swing plane */}
            <mesh
              position={[h1.x, DOOR_HEIGHT / 2, h1.z]}
              rotation={[0, -angle, 0]}
              onClick={tool === 'select' ? (e) => { e.stopPropagation(); setSelected(d.id); } : undefined}
            >
              <boxGeometry args={[leafLen, DOOR_HEIGHT, 0.05]} />
              <meshStandardMaterial color={selected ? '#4f9cf9' : '#c88a3c'} transparent opacity={0.85} />
            </mesh>
            <Line points={arcPts} color={selected ? '#4f9cf9' : '#c88a3c'} lineWidth={1.5} />
            <Html position={[px, DOOR_HEIGHT + 0.15, pz]} center distanceFactor={10}>
              <div className="label label-door">{d.width.toFixed(2)} m</div>
            </Html>
          </group>
        );
      })}
    </group>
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
            <Html position={[mid.x, 0.1, mid.z]} center distanceFactor={10}>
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
          <Html key={w.id} position={[(w.a.x + w.b.x) / 2, 2.6, (w.a.z + w.b.z) / 2]} center distanceFactor={10}>
            <div className="label label-dim">{len.toFixed(2)} m</div>
          </Html>
        );
      })}
    </group>
  );
}

export type { Door, Dimension };