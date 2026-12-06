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
import type { Vec2 } from '../types';

/** r3f reports pointer travel in px between down and up; >6 means "was a drag". */
export const DRAG_DELTA_PX = 6;

/**
 * Drag-Modul (Issue #16/#17): Owner des Pointer-Lifecycle.
 *
 * - reine Reduktion lebt in dragStep.ts (Issue #16)
 * - die Event-Brücke (DragController.tsx) füttert moveDrag/endDrag; sie ist
 *   DAUERHAFT gemountet, damit kein Move/Release vor dem React-Commit
 *   verloren geht (schnische Drags endeten sonst mit veraltetem Anker)
 * - die Aufrufer starten nur noch einen Drag über beginDrag (Art + Anker)
 *   und kennen weder Capture-Brücke noch Unterdrückungs-Flags: die
 *   Click-Suppression nach Rubber-Band/Drehgriff/Resize ist verdeckte
 *   Implementation hinter handleFloorClick.
 *
 * Kamerasteuerung: das Einfrieren der OrbitControls passiert bewusst
 * SYNCHRON in begin()/finish() (nicht im React-Effect des Controllers) —
 * ein Frame Verzögerung würde die Kamera mitten in den Drag rotieren lassen.
 */

/** Drag-Arten für das Caller-Interface (Art + Anker). */
export type DragBegin =
  | { kind: 'group'; anchorId: string; px: number; pz: number; shift: boolean }
  | { kind: 'rotate'; ids: string[]; px: number; pz: number }
  | { kind: 'resize'; id: string; corner: number; px: number; pz: number; shift: boolean }
  | { kind: 'point'; wallId: string; which: 'a' | 'b' | number; px: number; pz: number }
  | { kind: 'wallDraw'; px: number; pz: number }
  | { kind: 'rubber'; px: number; pz: number; shift: boolean };

interface DragSession {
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
/** verdeckt: ein Drag dieser Art darf den nächsten Boden-Klick nicht auswerten */
let suppressNextFloorClick = false;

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
      suppressNextFloorClick = true;
      break;
    case 'none':
      break;
  }
}

/* ---------- Caller-Interface ---------- */

/**
 * Einen Drag starten — das komplette Caller-Interface. Art + Anker genügen;
 * Snapshot, Shift-Listener, Kamerasteuerung und Click-Suppression sind
 * innere Angelegenheiten.
 */
export function beginDrag(b: DragBegin) {
  const s = useStore.getState();
  switch (b.kind) {
    case 'group': {
      let ids = s.selectedIds;
      if (!ids.includes(b.anchorId)) {
        ids = [b.anchorId];
        s.setSelected(b.anchorId);
      }
      if (resolveAll(ids, s).length === 0) return;
      drag = {
        state: { kind: 'group', anchorId: b.anchorId, sx: b.px, sz: b.pz, shift: b.shift, rigid: { ids, source: rigidSourceOf(ids) } },
        snap: { ...freshSnap(), selectedIds: ids },
        last: { x: b.px, z: b.pz },
        shiftHeld: begin(b.shift),
      };
      return;
    }
    case 'rotate': {
      if (b.ids.length < 1) return;
      const pivot = rotationPivot(b.ids, s);
      if (!pivot || resolveAll(b.ids, s).length === 0) return;
      // a0 stays null until the first meaningful pointer move: grabbing the knob
      // exactly on the pivot gives atan2(0,0)=0, which would inject a fake angle
      drag = {
        state: { kind: 'rotate', pivot, a0: null, angle: 0, rigid: { ids: b.ids, source: rigidSourceOf(b.ids) } },
        snap: freshSnap(),
        last: { x: b.px, z: b.pz },
        shiftHeld: begin(),
      };
      return;
    }
    case 'resize': {
      const f = s.furniture.find((x) => x.id === b.id);
      if (!f) return;
      drag = {
        state: { kind: 'resize', id: b.id, corner: b.corner },
        snap: { ...freshSnap(), furniture: { ...f } },
        last: { x: b.px, z: b.pz },
        shiftHeld: begin(b.shift),
      };
      return;
    }
    case 'point': {
      drag = { state: { kind: 'point', wallId: b.wallId, which: b.which }, snap: freshSnap(), last: { x: b.px, z: b.pz }, shiftHeld: begin() };
      return;
    }
    case 'wallDraw': {
      const snap = freshSnap();
      const down = dockEndpoint(snapPoint({ x: b.px, z: b.pz }, snapshotPolicy(snap)), wallEnds(snap.walls));
      const pending = s.pendingWall;
      drag = {
        state: { kind: 'wallDraw', a: pending ? { ...pending.a } : down, down, fromPending: pending !== null },
        snap,
        last: down,
        shiftHeld: begin(),
      };
      return;
    }
    case 'rubber': {
      const snap = freshSnap();
      const p = snapPoint({ x: b.px, z: b.pz }, snapshotPolicy(snap));
      suppressNextFloorClick = false; // a fresh press invalidates any stale suppression
      drag = { state: { kind: 'rubber', x0: p.x, z0: p.z, shift: b.shift }, snap, last: p, shiftHeld: begin(b.shift) };
      return;
    }
  }
}

/**
 * Klick auf den Boden auswerten (Select-Tool). Gibt true zurück, wenn der
 * Klick die Auswahl leeren soll; nach Rubber-Band-, Drehgriff- oder
 * Resize-Drag grüßt der Klick nicht mehr — die Suppression ist hier
 * verdeckt, kein Aufrufer-Fakt.
 */
export function handleFloorClick(): boolean {
  if (suppressNextFloorClick) {
    suppressNextFloorClick = false;
    return false;
  }
  return true;
}

/* ---------- move / end (von der Event-Brücke gefüttert) ---------- */

/** Moves einsammeln — wird von der Event-Brücke (DragController) gefüttert. */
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
    const f = s.furniture.find((x) => x.id === d.state.id);
    if (f) d.snap.furniture = { ...f };
  }
  d.last = { x: wx, z: wz };
}

/**
 * Laufende Drag-Session als Referenz (null = keine). Dient als
 * Identitätsanker: Das Safety-Net (DragController) merkt sich die Session
 * beim pointerup und schließt über endDrag(session) nur noch genau diese —
 * ist sie inzwischen beendet oder ersetzt, bleibt der neue Zustand unangetastet.
 */
export function activeDrag(): object | null {
  return drag;
}

/**
 * Drag beenden — wird von der Event-Brücke (DragController) gefüttert.
 * Idempotent: ohne laufende Session ein No-op. Mit `session` zusätzlich
 * identitätsgeprüft (Safety-Net-Timeouts alter Drags laufen ins Leere).
 */
export function endDrag(session?: object) {
  if (!drag) return;
  if (session !== undefined && session !== drag) return;
  const d = drag;
  const s = useStore.getState();

  switch (d.state.kind) {
    case 'wallDraw':
      applyEnd(endWallDraw(d.state, d.last, d.snap));
      break;
    case 'rubber': {
      s.setRubberRect(null);
      suppressNextFloorClick = true;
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