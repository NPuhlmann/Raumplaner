import type { Furniture, Plan, Vec2, Wall } from './types';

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

export const dist = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);

/* ---------- walls as polylines (a -> ...points -> b) ---------- */

/** All vertices of a wall in order: [a, ...interior points, b]. */
export function wallPoints(w: Wall): Vec2[] {
  return [w.a, ...(w.points ?? []), w.b];
}

/** Total length of a (possibly kinked) wall. */
export function wallLength(w: Wall): number {
  const pts = wallPoints(w);
  let len = 0;
  for (let i = 0; i + 1 < pts.length; i++) len += dist(pts[i], pts[i + 1]);
  return len;
}

/** Scale a (possibly kinked) wall from endpoint a so its total length becomes newLen. */
export function scaleWall(w: Wall, newLen: number): Pick<Wall, 'a' | 'b' | 'points'> {
  const pts = wallPoints(w);
  const cur = wallLength(w);
  if (cur === 0 || newLen <= 0) return { a: w.a, b: w.b, points: w.points };
  const f = newLen / cur;
  const scaled = pts.map((p) => ({ x: w.a.x + (p.x - w.a.x) * f, z: w.a.z + (p.z - w.a.z) * f }));
  const interior = scaled.slice(1, -1);
  return { a: scaled[0], b: scaled[scaled.length - 1], points: interior.length ? interior : undefined };
}

/** Rotate a wall around its own midpoint by rad (keeps length, changes direction). */
export function rotateWall(w: Wall, rad: number): Pick<Wall, 'a' | 'b' | 'points'> {
  return rotateWallAround(w, rad, { x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 });
}

/** Rotate a point around a pivot by rad (right-handed rotation in the XZ plane). */
export function rotateAround(p: Vec2, rad: number, pivot: Vec2): Vec2 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = p.x - pivot.x;
  const dz = p.z - pivot.z;
  return { x: pivot.x + dx * c - dz * s, z: pivot.z + dx * s + dz * c };
}

/** Rotate a wall rigidly around an arbitrary pivot (keeps length and shape). */
export function rotateWallAround(w: Wall, rad: number, pivot: Vec2): Pick<Wall, 'a' | 'b' | 'points'> {
  const pts = wallPoints(w).map((p) => rotateAround(p, rad, pivot));
  const interior = pts.slice(1, -1);
  return { a: pts[0], b: pts[pts.length - 1], points: interior.length ? interior : undefined };
}

/** Centroid (average of vertex positions) of all selected entities. */
export function selectionCentroid(
  ids: string[],
  plan: { walls: Wall[]; doors: { id: string; x: number; z: number }[]; furniture: { id: string; x: number; z: number }[] }
): Vec2 | null {
  let sx = 0, sz = 0, n = 0;
  const visit = (x: number, z: number) => { sx += x; sz += z; n++; };
  for (const id of ids) {
    const w = plan.walls.find((x) => x.id === id);
    if (w) {
      for (const p of wallPoints(w)) visit(p.x, p.z);
      continue;
    }
    const d = plan.doors.find((x) => x.id === id);
    if (d) visit(d.x, d.z);
    const f = plan.furniture.find((x) => x.id === id);
    if (f) visit(f.x, f.z);
  }
  return n === 0 ? null : { x: sx / n, z: sz / n };
}

/**
 * Center a selection rotates around, Excalidraw-style: for a single item
 * its own center; for several items the centroid of all selected objects
 * (so a table + chairs rotate rigidly around the group's middle).
 */
export function rotationPivot(
  ids: string[],
  plan: { walls: Wall[]; doors: { id: string; x: number; z: number }[]; furniture: { id: string; x: number; z: number }[] }
): Vec2 | null {
  if (ids.length === 1) {
    const id = ids[0];
    const f = plan.furniture.find((x) => x.id === id);
    if (f) return { x: f.x, z: f.z };
    const d = plan.doors.find((x) => x.id === id);
    if (d) return { x: d.x, z: d.z };
    const w = plan.walls.find((x) => x.id === id);
    if (w) return { x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 };
    return null;
  }
  return selectionCentroid(ids, plan);
}

/* ---------- doors: closest point on any wall segment ---------- */

export interface WallHit {
  wall: Wall;
  /** closest point on the wall polyline */
  point: Vec2;
  /** direction of the wall segment at that point, radians */
  angle: number;
  /** length of that segment */
  segLen: number;
  distance: number;
}

/** Closest point on any wall polyline within maxDist of p. */
export function closestOnWalls(p: Vec2, walls: Wall[], maxDist: number): WallHit | null {
  let best: WallHit | null = null;
  for (const w of walls) {
    const pts = wallPoints(w);
    for (let i = 0; i + 1 < pts.length; i++) {
      const hit = closestOnSegment(p, pts[i], pts[i + 1]);
      if (hit.distance <= maxDist && (!best || hit.distance < best.distance)) {
        const segLen = dist(pts[i], pts[i + 1]);
        best = {
          wall: w,
          point: hit.point,
          angle: segLen > 0 ? Math.atan2(pts[i + 1].z - pts[i].z, pts[i + 1].x - pts[i].x) : 0,
          segLen,
          distance: hit.distance,
        };
      }
    }
  }
  return best;
}

/* ---------- rubber-band selection rectangles (world XZ) ---------- */

export interface Rect {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export function normalizeRect(a: Vec2, b: Vec2): Rect {
  return {
    minX: Math.min(a.x, b.x),
    minZ: Math.min(a.z, b.z),
    maxX: Math.max(a.x, b.x),
    maxZ: Math.max(a.z, b.z),
  };
}

export function pointInRect(p: Vec2, r: Rect): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
}

function segsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const d = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const d1 = d(b1, b2, a1);
  const d2 = d(b1, b2, a2);
  const d3 = d(a1, a2, b1);
  const d4 = d(a1, a2, b2);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

/** True if segment a-b touches or crosses the rect. */
export function segmentIntersectsRect(a: Vec2, b: Vec2, r: Rect): boolean {
  if (pointInRect(a, r) || pointInRect(b, r)) return true;
  const c: Vec2[] = [
    { x: r.minX, z: r.minZ },
    { x: r.maxX, z: r.minZ },
    { x: r.maxX, z: r.maxZ },
    { x: r.minX, z: r.maxZ },
  ];
  for (let i = 0; i < 4; i++) {
    if (segsIntersect(a, b, c[i], c[(i + 1) % 4])) return true;
  }
  return false;
}

/** Ids of all plan entities touched by the rect (furniture, walls, doors, dimensions). */
export function idsInRect(plan: Plan, r: Rect): string[] {
  const ids: string[] = [];
  for (const f of plan.furniture) {
    if (pointInRect({ x: f.x, z: f.z }, r) || obbCorners(f).some((c) => pointInRect(c, r))) ids.push(f.id);
  }
  for (const w of plan.walls) {
    const pts = wallPoints(w);
    if (pts.some((p) => pointInRect(p, r))) {
      ids.push(w.id);
      continue;
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      if (segmentIntersectsRect(pts[i], pts[i + 1], r)) {
        ids.push(w.id);
        break;
      }
    }
  }
  for (const d of plan.doors) {
    if (pointInRect({ x: d.x, z: d.z }, r)) ids.push(d.id);
  }
  for (const dim of plan.dimensions) {
    if (pointInRect(dim.from, r) || pointInRect(dim.to, r) || segmentIntersectsRect(dim.from, dim.to, r)) ids.push(dim.id);
  }
  return ids;
}
/* ---------- corner-handle resizing (Excalidraw-style) ---------- */

/**
 * Local sign pair (sx, sz) of a corner handle, in obbCorners order:
 * (-,-) (+,-) (+,+) (-,+). Single source of truth for the corner indexing
 * used by resizeFromCorner and by the handle rendering.
 */
export const CORNER_SIGNS: readonly [number, number][] = Object.freeze([[-1, -1], [1, -1], [1, 1], [-1, 1]]);

export interface ResizeOpts {
  /** proportional scaling (shift held): the aspect ratio w/d is kept */
  proportional: boolean;
  /** snap resulting dimensions to this grid in meters; null = no snapping */
  grid: number | null;
  /** minimum width/depth in meters */
  min: number;
}

/**
 * Resize a furniture piece by dragging one of its corners: the opposite
 * corner acts as the fixed anchor, width/depth are measured along the
 * furniture's LOCAL axes (correct for any rot), and the center moves so the
 * anchor stays in place. Corner order matches obbCorners; world positions
 * follow the renderer's three.js rotation.y convention:
 * world = center + (lx·cos + lz·sin, -lx·sin + lz·cos).
 */
export function resizeFromCorner(
  f: Pick<Furniture, 'x' | 'z' | 'w' | 'd' | 'rot'>,
  corner: number,
  pointer: Vec2,
  opts: ResizeOpts
): Pick<Furniture, 'x' | 'z' | 'w' | 'd'> {
  const [sx, sz] = CORNER_SIGNS[corner] ?? CORNER_SIGNS[0];
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  // anchor world position (opposite corner) and pointer in furniture-local coords
  const alx0 = -sx * (f.w / 2);
  const alz0 = -sz * (f.d / 2);
  const anchorWorld: Vec2 = { x: f.x + alx0 * c + alz0 * s, z: f.z - alx0 * s + alz0 * c };
  const dx = pointer.x - f.x;
  const dz = pointer.z - f.z;
  const pLocalX = dx * c - dz * s;
  const pLocalZ = dx * s + dz * c;
  const aLocalX = alx0;
  const aLocalZ = alz0;

  const rawW = Math.max(opts.min, Math.abs(pLocalX - aLocalX));
  const rawD = Math.max(opts.min, Math.abs(pLocalZ - aLocalZ));
  let w = rawW;
  let d = rawD;
  if (opts.proportional) {
    // dominant axis leads; with snapping the SCALE FACTOR snaps (via the
    // dominant base dimension) so the ratio stays exact
    const k = Math.max(rawW / f.w, rawD / f.d);
    const base = rawW / f.w >= rawD / f.d ? f.w : f.d;
    const kSnapped = opts.grid !== null ? Math.max(opts.min / base, (Math.round((k * base) / opts.grid) * opts.grid) / base) : k;
    w = Math.max(opts.min, f.w * kSnapped);
    d = Math.max(opts.min, f.d * kSnapped);
  } else if (opts.grid !== null) {
    w = Math.max(opts.min, Math.round(w / opts.grid) * opts.grid);
    d = Math.max(opts.min, Math.round(d / opts.grid) * opts.grid);
  }
  // new center: anchor world minus the anchor's NEW local offset, rotated to world
  const alx = -sx * (w / 2);
  const alz = -sz * (d / 2);
  const x = anchorWorld.x - (alx * c + alz * s);
  const z = anchorWorld.z - (-alx * s + alz * c);
  return { x, z, w, d };
}
