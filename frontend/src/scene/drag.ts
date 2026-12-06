import { useStore } from '../store';
import { dockEndpoint, snapPoint, wallEnds } from '../snap';
import { getOrbitControls } from './orbitControls';
import { applyPatches, resolveAll, rotateEntities, rotationPivot, type SelectionSource } from '../selection';
import {
  endGroup,
  endRubber,
  endWallDraw,
  snapshotPolicy,
  stepGroup,
  stepPoint,
  stepResize,
  stepRotate,
  stepRubber,
  stepWallDraw,
  type DragSnapshot,
  type DragState,
  type EndResult,
} from './dragStep';
import type { Furniture, Vec2, Wall } from '../types';

/** r3f reports pointer travel in px between down and up; >6 means "was a drag". */
export const DRAG_DELTA_PX = 6;

/**
 * Dünner Wrapper über der reinen Drag-Reduktion (dragStep.ts, Issue #16):
 * er besitzt den laufenden Drag, füttert ihn mit Store-Snapshots und
 * Zeigerpositionen und schreibt die Ergebnisse (Patches, Fertig-Entscheidung)
 * in den Store. Der Pointer-Lifecycle (CaptureBridge, Safety-Net,
 * Kamerasteuerung, Click-Suppression) bleibt hier, bis Issue #17 ihn bündelt.
 *
 * kinds:
 *  - group:    move all selected entities together (relative offsets kept)
 *  - point:    drag a wall endpoint ('a'/'b') or an interior kink point (index)
 *  - wallDraw: press-drag-release creates a wall (wall tool)
 *  - rubber:   rubber-band selection rectangle (select tool)
 *  - rotate:   rotation drag on the pivot handle
 *  - resize:   drag a furniture corner handle to scale width/depth
 */

export interface DragSession {
  state: DragState;
  /** Plan-Snapshot für die reine Reduktion */
  snap: DragSnapshot;
  /** letzte Zeigerposition in Weltkoordinaten (Fertig-Entscheidung) */
  last: Vec2;
  /** live shift state while a drag runs (shift pressed/released mid-drag) */
  shiftHeld: boolean;
}

let drag: DragSession | null = null;
let shiftListenersActive = false;
/** set when a rubber-band or rotation drag just ended, so the following click doesn't clear the selection */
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
  if (drag) drag.shiftHeld = down;
}
const shiftKeyDown = (e: KeyboardEvent) => onShiftKey(e, true);
const shiftKeyUp = (e: KeyboardEvent) => onShiftKey(e, false);

/** Kamerasteuerung einfrieren + Shift-Listener; `shift` keimt den Live-Zustand. */
function begin(shift = false): boolean {
  const controls = getOrbitControls();
  if (controls) controls.enabled = false;
  if (!shiftListenersActive) {
    window.addEventListener('keydown', shiftKeyDown);
    window.addEventListener('keyup', shiftKeyUp);
    shiftListenersActive = true;
  }
  useStore.getState().setDragActive(true);
  return shift;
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

/** Frischer Snapshot aus dem Store für die reine Reduktion. */
function freshSnap(): DragSnapshot {
  const s = useStore.getState();
  return { walls: s.walls, furniture: null, selectedIds: s.selectedIds, snapEnabled: s.snapEnabled, gridSize: s.gridSize };
}

/** Aufgelöste Items eines Drags als Source für move/rotateEntities. */
function rigidSourceOf(ids: string[]): SelectionSource {
  const s = useStore.getState();
  const items = resolveAll(ids, s);
  return {
    walls: items.flatMap((it) => (it.kind === 'wall' ? [it.wall] : [])),
    doors: items.flatMap((it) => (it.kind === 'door' ? [it.door] : [])),
    furniture: items.flatMap((it) => (it.kind === 'furniture' ? [it.furniture] : [])),
  };
}

/** EndResult in Store-Aktionen übersetzen (einziger Ort dieser Übersetzung). */
function applyEnd(res: EndResult) {
  const s = useStore.getState();
  switch (res.kind) {
    case 'wallAdded':
      s.addWall(res.a, res.b);
      break;
    case 'pendingWall':
      s.setPendingWall({ a: res.p, b: res.p });
      break;
    case 'pendingWallCleared':
      s.setPendingWall(null);
      break;
    case 'selection':
      s.setSelectedMany(res.ids);
      break;
    case 'selectionCleared':
      s.clearSelection();
      break;
    case 'collapseTo':
      s.setSelected(res.id);
      break;
    case 'suppressClick':
      clickSuppressed = true;
      break;
    case 'none':
      break;
  }
}

/* ---------- rigid rotation (inspector buttons) ---------- */

/**
 * Rotate the whole current selection rigidly around its pivot (Pivot-Regel
 * aus dem Selektions-Modul): positions orbit the pivot, each object's own rot
 * increases by the same angle — relative distances stay preserved.
 */
export function rotateSelection(ids: string[], rad: number) {
  const s = useStore.getState();
  const pivot = rotationPivot(ids, s);
  if (!pivot) return;
  applyPatches(rotateEntities(ids, rad, pivot, rigidSourceOf(ids)), s.update);
}

/* ---------- group drag (move whole selection) ---------- */

export function startGroupDrag(anchorId: string, px: number, pz: number, shift: boolean) {
  const s = useStore.getState();
  let ids = s.selectedIds;
  if (!ids.includes(anchorId)) {
    ids = [anchorId];
    s.setSelected(anchorId);
  }
  if (resolveAll(ids, s).length === 0) return;
  drag = {
    state: { kind: 'group', anchorId, sx: px, sz: pz, shift, rigid: { ids, source: rigidSourceOf(ids) } },
    snap: { ...freshSnap(), selectedIds: ids },
    last: { x: px, z: pz },
    shiftHeld: begin(shift),
  };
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
  if (resolveAll(ids, s).length === 0) return;
  // a0 stays null until the first meaningful pointer move: grabbing the knob
  // exactly on the pivot gives atan2(0,0)=0, which would inject a fake angle
  drag = {
    state: { kind: 'rotate', pivot, a0: null, angle: 0, rigid: { ids, source: rigidSourceOf(ids) } },
    snap: freshSnap(),
    last: { x: px, z: pz },
    shiftHeld: begin(),
  };
}

/* ---------- corner-handle resize drag (single furniture) ---------- */

/**
 * Start a resize drag on a furniture corner handle: width/depth scale live
 * along the furniture's local axes, the opposite corner stays fixed. Shift
 * (pressed or released mid-drag) scales proportionally.
 */
export function startResizeDrag(id: string, corner: number, px: number, pz: number, shift: boolean) {
  const s = useStore.getState();
  const f = s.furniture.find((x) => x.id === id);
  if (!f) return;
  drag = {
    state: { kind: 'resize', id, corner },
    snap: { ...freshSnap(), furniture: { ...f } },
    last: { x: px, z: pz },
    shiftHeld: begin(shift),
  };
}

/* ---------- wall point drag (endpoint or kink) ---------- */

export function startPointDrag(wallId: string, which: 'a' | 'b' | number, px: number, pz: number) {
  drag = { state: { kind: 'point', wallId, which }, snap: freshSnap(), last: { x: px, z: pz }, shiftHeld: begin() };
}

/* ---------- wall draw (press-drag-release) ---------- */

export function startWallDraw(px: number, pz: number) {
  const s = useStore.getState();
  const snap = freshSnap();
  const down = dockEndpoint(snapPoint({ x: px, z: pz }, snapshotPolicy(snap)), wallEnds(snap.walls));
  const pending = s.pendingWall;
  drag = {
    state: { kind: 'wallDraw', a: pending ? { ...pending.a } : down, down, fromPending: pending !== null },
    snap,
    last: down,
    shiftHeld: begin(),
  };
}

/* ---------- rubber-band selection ---------- */

export function startRubber(px: number, pz: number, shift: boolean) {
  const snap = freshSnap();
  const p = snapPoint({ x: px, z: pz }, snapshotPolicy(snap));
  clickSuppressed = false; // a fresh press invalidates any stale suppression flag
  drag = {
    state: { kind: 'rubber', x0: p.x, z0: p.z, shift },
    snap,
    last: p,
    shiftHeld: begin(shift),
  };
}

/* ---------- move / end ---------- */

export function moveDrag(wx: number, wz: number) {
  if (!drag) return;
  const d = drag;
  const s = useStore.getState();

  const res =
    d.state.kind === 'group' ? stepGroup(d.state, wx, wz, d.snap)
    : d.state.kind === 'point' ? stepPoint(d.state, wx, wz, d.snap)
    : d.state.kind === 'wallDraw' ? stepWallDraw(d.state, wx, wz, d.snap)
    : d.state.kind === 'rubber' ? stepRubber(d.state, wx, wz, d.snap)
    : d.state.kind === 'rotate' ? stepRotate(d.state, wx, wz, d.snap)
    : stepResize(d.state, wx, wz, d.snap, d.shiftHeld);

  applyPatches(res.patches, s.update);
  if (res.rotate) d.state = { ...d.state, ...res.rotate } as typeof d.state;
  if (res.view?.pendingWall !== undefined) s.setPendingWall(res.view.pendingWall);
  if (res.view?.rubberRect !== undefined) s.setRubberRect(res.view.rubberRect);
  if (res.view?.hoverPoint) s.setHoverPoint(res.view.hoverPoint);
  if (d.state.kind === 'resize') {
    // resize changed the furniture: keep the snapshot in sync for the next step
    const f = s.furniture.find((x) => x.id === (d.state as Extract<DragState, { kind: 'resize' }>).id);
    if (f) d.snap.furniture = { ...f };
  }
  d.last = { x: wx, z: wz };
}

export function endDrag() {
  if (!drag) return;
  const d = drag;
  const s = useStore.getState();

  switch (d.state.kind) {
    case 'wallDraw':
      applyEnd(endWallDraw(d.state, d.last, d.snap));
      break;
    case 'rubber': {
      s.setRubberRect(null);
      clickSuppressed = true;
      applyEnd(endRubber(d.state, d.last, d.snap, s.getPlan()));
      break;
    }
    case 'group':
      applyEnd(endGroup(d.state, d.last, d.snap));
      break;
    case 'rotate':
    case 'resize':
      // the pointerup/click after these drags must not clear the selection
      applyEnd({ kind: 'suppressClick' });
      break;
    case 'point':
      break;
  }
  finish();
}

export type { Furniture, Wall };