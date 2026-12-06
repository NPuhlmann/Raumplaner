import { useStore, dist } from '../store';
import { dockEndpoint, policyFrom, snapDelta, snapPoint, wallEnds } from '../snap';
import { getOrbitControls } from './orbitControls';
import { idsInRect, normalizeRect, resizeFromCorner, rotateAround, rotateWallAround, rotationPivot } from '../geometry';
import type { Vec2, Wall } from '../types';

/** r3f reports pointer travel in px between down and up; >6 means "was a drag". */
export const DRAG_DELTA_PX = 6;

/**
 * Unified pointer-drag state for the scene. Exactly one drag is active at a
 * time; the CaptureBridge (Walls.tsx) feeds world coordinates into
 * moveDrag() so drags keep working after the pointer leaves the mesh.
 *
 * kinds:
 *  - group:    move all selected entities together (relative offsets kept)
 *  - point:    drag a wall endpoint ('a'/'b') or an interior kink point (index)
 *  - wallDraw: press-drag-release creates a wall (wall tool)
 *  - rubber:   rubber-band selection rectangle (select tool)
 *  - resize:   drag a furniture corner handle to scale width/depth (single furniture)
 */

type DragItem =
  | { type: 'furniture' | 'door'; id: string; x: number; z: number }
  | { type: 'wall'; id: string; a: Vec2; b: Vec2 };

type Drag =
  | { kind: 'group'; anchorId: string; sx: number; sz: number; shift: boolean; items: DragItem[] }
  | { kind: 'point'; wallId: string; which: 'a' | 'b' | number }
  | { kind: 'wallDraw'; a: Vec2; down: Vec2; fromPending: boolean }
  | { kind: 'rubber'; x0: number; z0: number; x1: number; z1: number; shift: boolean }
  | { kind: 'rotate'; pivot: Vec2; a0: number | null; items: RotateItem[]; angle: number }
  | { kind: 'resize'; id: string; corner: number };

/** Snapshot of a selected entity for rigid group rotation. */
type RotateItem =
  | { type: 'furniture' | 'door'; id: string; x: number; z: number; rot: number }
  | { type: 'wall'; id: string; wall: Wall };

let drag: Drag | null = null;
let last: Vec2 = { x: 0, z: 0 };
/** live shift state while a drag runs (shift pressed/released mid-drag) */
let shiftHeld = false;
let shiftListenersActive = false;
/** set when a rubber-band drag just ended, so the following plane click doesn't clear the new selection */
let clickSuppressed = false;

export function isDragging(): boolean {
  return drag !== null;
}

export function consumeClickSuppressed(): boolean {
  const v = clickSuppressed;
  clickSuppressed = false;
  return v;
}

function onShiftKey(e: KeyboardEvent, down: boolean) {
  if (e.key === 'Shift') shiftHeld = down;
}
const shiftKeyDown = (e: KeyboardEvent) => onShiftKey(e, true);
const shiftKeyUp = (e: KeyboardEvent) => onShiftKey(e, false);

/** `shift` seeds the live shift state (shift may already be held at drag start). */
function begin(shift = false) {
  const controls = getOrbitControls();
  if (controls) controls.enabled = false;
  if (!shiftListenersActive) {
    window.addEventListener('keydown', shiftKeyDown);
    window.addEventListener('keyup', shiftKeyUp);
    shiftListenersActive = true;
  }
  shiftHeld = shift;
  useStore.getState().setDragActive(true);
}

function finish() {
  drag = null;
  useStore.getState().setDragActive(false);
  if (shiftListenersActive) {
    window.removeEventListener('keydown', shiftKeyDown);
    window.removeEventListener('keyup', shiftKeyUp);
    shiftListenersActive = false;
  }
  const controls = getOrbitControls();
  if (controls) controls.enabled = true;
}

/** Snap-Policy aus dem Store — einziger Ort, wo die Drag-Logik den Store für Snap liest. */
function snapPolicy() {
  return policyFrom(useStore.getState());
}

/* ---------- rigid group rotation (inspector button) ---------- */

/**
 * Rotate the whole current selection rigidly around its centroid: positions
 * orbit the pivot, each object's own rot increases by the same angle —
 * relative distances and angles stay preserved.
 */
export function rotateSelection(ids: string[], rad: number) {
  const s = useStore.getState();
  const pivot = rotationPivot(ids, s);
  if (!pivot) return;
  for (const id of ids) {
    const f = s.furniture.find((x) => x.id === id);
    if (f) {
      s.updateFurniture(id, { ...rotateAround({ x: f.x, z: f.z }, rad, pivot), rot: f.rot + rad });
      continue;
    }
    const d = s.doors.find((x) => x.id === id);
    if (d) {
      s.updateDoor(id, { ...rotateAround({ x: d.x, z: d.z }, rad, pivot), rot: d.rot + rad });
      continue;
    }
    const w = s.walls.find((x) => x.id === id);
    if (w) s.updateWall(id, rotateWallAround(w, rad, pivot));
  }
}

/* ---------- group drag (move whole selection) ---------- */

export function startGroupDrag(anchorId: string, px: number, pz: number, shift: boolean) {
  const s = useStore.getState();
  let ids = s.selectedIds;
  if (!ids.includes(anchorId)) {
    ids = [anchorId];
    s.setSelected(anchorId);
  }
  const items: DragItem[] = [];
  for (const id of ids) {
    const f = s.furniture.find((x) => x.id === id);
    if (f) items.push({ type: 'furniture', id, x: f.x, z: f.z });
    const d = s.doors.find((x) => x.id === id);
    if (d) items.push({ type: 'door', id, x: d.x, z: d.z });
    const w = s.walls.find((x) => x.id === id);
    if (w) items.push({ type: 'wall', id, a: { ...w.a }, b: { ...w.b } });
  }
  if (items.length === 0) return;
  drag = { kind: 'group', anchorId, sx: px, sz: pz, shift, items };
  last = { x: px, z: pz };
  begin();
}

/* ---------- pivot-handle rotation drag ---------- */

/**
 * Start a rotation drag on the pivot handle: the selection follows the
 * pointer's angle around the pivot (Excalidraw-style turn handle).
 */
export function startRotateDrag(ids: string[], px: number, pz: number) {
  const s = useStore.getState();
  if (ids.length < 1) return;
  const pivot = rotationPivot(ids, s);
  if (!pivot) return;
  const items: RotateItem[] = [];
  for (const id of ids) {
    const f = s.furniture.find((x) => x.id === id);
    if (f) { items.push({ type: 'furniture', id, x: f.x, z: f.z, rot: f.rot }); continue; }
    const d = s.doors.find((x) => x.id === id);
    if (d) { items.push({ type: 'door', id, x: d.x, z: d.z, rot: d.rot }); continue; }
    const w = s.walls.find((x) => x.id === id);
    if (w) items.push({ type: 'wall', id, wall: { ...w, a: { ...w.a }, b: { ...w.b }, points: w.points?.map((p) => ({ ...p })) } });
  }
  if (items.length === 0) return;
  // a0 stays null until the first meaningful pointer move: grabbing the knob
  // exactly on the pivot gives atan2(0,0)=0, which would inject a fake angle
  drag = { kind: 'rotate', pivot, a0: null, items, angle: 0 };
  last = { x: px, z: pz };
  begin();
}

/* ---------- corner-handle resize drag (single furniture) ---------- */

/** Minimum width/depth when resizing via corner handles, meters (5 cm). */
export const MIN_FURNITURE_SIZE = 0.05;

/**
 * Start a resize drag on a furniture corner handle: width/depth scale live
 * along the furniture's local axes, the opposite corner stays fixed. Shift
 * (pressed or released mid-drag) scales proportionally.
 */
export function startResizeDrag(id: string, corner: number, px: number, pz: number, shift: boolean) {
  const s = useStore.getState();
  if (!s.furniture.some((f) => f.id === id)) return;
  drag = { kind: 'resize', id, corner };
  last = { x: px, z: pz };
  begin(shift);
}

/* ---------- wall point drag (endpoint or kink) ---------- */

export function startPointDrag(wallId: string, which: 'a' | 'b' | number, px: number, pz: number) {
  drag = { kind: 'point', wallId, which };
  last = { x: px, z: pz };
  begin();
}

/* ---------- wall draw (press-drag-release) ---------- */

export function startWallDraw(px: number, pz: number) {
  const s = useStore.getState();
  const down = dockEndpoint(snapPoint({ x: px, z: pz }, snapPolicy()), wallEnds(s.walls));
  const pending = s.pendingWall;
  drag = { kind: 'wallDraw', a: pending ? { ...pending.a } : down, down, fromPending: pending !== null };
  last = down;
  begin();
}

/* ---------- rubber-band selection ---------- */

export function startRubber(px: number, pz: number, shift: boolean) {
  const p = snapPoint({ x: px, z: pz }, snapPolicy());
  clickSuppressed = false; // a fresh press invalidates any stale suppression flag
  drag = { kind: 'rubber', x0: p.x, z0: p.z, x1: p.x, z1: p.z, shift };
  last = p;
  begin();
}

/* ---------- move / end ---------- */

export function moveDrag(wx: number, wz: number) {
  if (!drag) return;
  const d = drag;
  const s = useStore.getState();
  const policy = snapPolicy();
  const p = snapPoint({ x: wx, z: wz }, policy);
  last = p;

  if (d.kind === 'group') {
    const { x: dx, z: dz } = snapDelta({ x: wx - d.sx, z: wz - d.sz }, policy);
    for (const it of d.items) {
      if (it.type === 'wall') {
        s.updateWall(it.id, {
          a: { x: it.a.x + dx, z: it.a.z + dz },
          b: { x: it.b.x + dx, z: it.b.z + dz },
        });
      } else {
        s.update(it.id, { x: it.x + dx, z: it.z + dz });
      }
    }
    return;
  }

  if (d.kind === 'point') {
    let pt = p;
    if (d.which === 'a' || d.which === 'b') {
      pt = dockEndpoint(pt, wallEnds(s.walls, d.wallId));
      s.updateWall(d.wallId, d.which === 'a' ? { a: pt } : { b: pt });
    } else {
      const w = s.walls.find((x) => x.id === d.wallId);
      if (!w) return;
      const pts = (w.points ?? []).map((old, i) => (i === d.which ? pt : old));
      s.updateWall(d.wallId, { points: pts.length ? pts : undefined });
    }
    return;
  }

  if (d.kind === 'wallDraw') {
    const b = dockEndpoint(p, wallEnds(s.walls));
    s.setPendingWall({ a: d.a, b });
    s.setHoverPoint(b);
    return;
  }

  if (d.kind === 'rubber') {
    d.x1 = p.x;
    d.z1 = p.z;
    s.setRubberRect({ x0: d.x0, z0: d.z0, x1: p.x, z1: p.z });
    return;
  }

  if (d.kind === 'resize') {
    const f = s.furniture.find((x) => x.id === d.id);
    if (!f) return;
    const r = resizeFromCorner(
      f,
      d.corner,
      { x: wx, z: wz },
      { proportional: shiftHeld, grid: s.snapEnabled ? s.gridSize : null, min: MIN_FURNITURE_SIZE }
    );
    s.updateFurniture(d.id, r);
    return;
  }

  if (d.kind === 'rotate') {
    // pointer angle relative to the pivot; moves landing on the pivot itself
    // (dist ~ 0) are ignored — atan2 there is meaningless
    const dist = Math.hypot(wx - d.pivot.x, wz - d.pivot.z);
    if (dist > 0.05) {
      const cur = Math.atan2(wz - d.pivot.z, wx - d.pivot.x);
      if (d.a0 === null) d.a0 = cur; // first meaningful move anchors the start angle
      const raw = cur - d.a0;
      d.angle = policy.enabled ? Math.round(raw / (Math.PI / 12)) * (Math.PI / 12) : raw; // 15° raster while snapping is on
    }
    const a = d.angle;
    // rotate each item from its ORIGINAL snapshot by the absolute angle
    for (const it of d.items) {
      if (it.type === 'wall') {
        s.updateWall(it.id, rotateWallAround(it.wall, a, d.pivot));
      } else {
        s.update(it.id, { ...rotateAround({ x: it.x, z: it.z }, a, d.pivot), rot: it.rot + a });
      }
    }
    return;
  }
}

export function endDrag() {
  if (!drag) return;
  const d = drag;
  const s = useStore.getState();

  if (d.kind === 'wallDraw') {
    const ends = wallEnds(s.walls);
    const up = last;
    if (dist(up, d.a) > 0.05) {
      s.addWall(d.a, dockEndpoint(up, ends));
    } else if (d.fromPending) {
      // plain click while a pending wall exists: complete or cancel it
      if (dist(d.down, d.a) > 0.05) s.addWall(d.a, dockEndpoint(d.down, ends));
      else s.setPendingWall(null);
    } else {
      // plain click: start the two-click wall flow
      const p = dockEndpoint(d.down, ends);
      s.setPendingWall({ a: p, b: p });
    }
    finish();
    return;
  }

  if (d.kind === 'rubber') {
    s.setRubberRect(null);
    clickSuppressed = true;
    const r = normalizeRect({ x: d.x0, z: d.z0 }, last);
    if (r.maxX - r.minX < 0.05 && r.maxZ - r.minZ < 0.05) {
      // treated as a click on empty floor
      if (!d.shift) s.clearSelection();
    } else {
      const hits = idsInRect(s.getPlan(), r);
      if (d.shift) s.setSelectedMany([...new Set([...s.selectedIds, ...hits])]);
      else s.setSelectedMany(hits);
    }
    finish();
    return;
  }

  if (d.kind === 'group') {
    // click (no movement) on an already-selected item collapses the selection to it
    if (!d.shift && dist(last, { x: d.sx, z: d.sz }) <= 0.05 && s.selectedIds.length > 1) {
      s.setSelected(d.anchorId);
    }
  }

  if (d.kind === 'rotate' || d.kind === 'resize') {
    // the pointerup/click after a drag must not clear the selection
    clickSuppressed = true;
  }

  finish();
}
