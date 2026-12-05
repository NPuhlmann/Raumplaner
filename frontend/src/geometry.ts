import type { Furniture, Vec2 } from './types';

/** Corners of a rotated rectangle (OBB), in world XZ coordinates. */
export function obbCorners(f: Pick<Furniture, 'x' | 'z' | 'w' | 'd' | 'rot'>): Vec2[] {
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  const hw = f.w / 2;
  const hd = f.d / 2;
  const local: Vec2[] = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];
  return local.map((p) => ({
    x: f.x + p.x * c - p.z * s,
    z: f.z + p.x * s + p.z * c,
  }));
}

/** SAT overlap test for two convex polygons. */
function polysOverlap(a: Vec2[], b: Vec2[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      // normal of edge
      const nx = -(p2.z - p1.z);
      const nz = p2.x - p1.x;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of a) {
        const proj = p.x * nx + p.z * nz;
        minA = Math.min(minA, proj);
        maxA = Math.max(maxA, proj);
      }
      for (const p of b) {
        const proj = p.x * nx + p.z * nz;
        minB = Math.min(minB, proj);
        maxB = Math.max(maxB, proj);
      }
      if (maxA < minB || maxB < minA) return false; // separating axis found
    }
  }
  return true;
}

/** Set of furniture ids that overlap with at least one other furniture. */
export function overlappingIds(furniture: Furniture[]): Set<string> {
  const result = new Set<string>();
  const boxes = furniture.map((f) => ({ id: f.id, corners: obbCorners(f) }));
  // cheap bbox pre-filter
  const bboxes = furniture.map((f) => {
    const cs = obbCorners(f);
    return {
      minX: Math.min(...cs.map((p) => p.x)),
      maxX: Math.max(...cs.map((p) => p.x)),
      minZ: Math.min(...cs.map((p) => p.z)),
      maxZ: Math.max(...cs.map((p) => p.z)),
    };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const A = bboxes[i], B = bboxes[j];
      if (A.maxX < B.minX || B.maxX < A.minX || A.maxZ < B.minZ || B.maxZ < A.minZ) continue;
      if (polysOverlap(boxes[i].corners, boxes[j].corners)) {
        result.add(boxes[i].id);
        result.add(boxes[j].id);
      }
    }
  }
  return result;
}

/** Point-to-segment distance + closest point, used for door placement. */
export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): { t: number; point: Vec2; distance: number } {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  if (len2 === 0) return { t: 0, point: a, distance: dist(p, a) };
  let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const point = { x: a.x + t * dx, z: a.z + t * dz };
  return { t, point, distance: dist(p, point) };
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);