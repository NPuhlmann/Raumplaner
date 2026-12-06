import { dist, idsInRect, normalizeRect, resizeFromCorner } from '../geometry';
import { dockEndpoint, policyFrom, snapPoint, wallEnds, type SnapPolicy } from '../snap';
import { moveEntities, rotateEntities, type SelectionPatch, type SelectionSource } from '../selection';
import type { Furniture, Plan, Vec2, Wall } from '../types';

/**
 * Drag-Logik als reine Reduktion (Issue #16): aus Drag-Zustand +
 * Plan-Snapshot + Zeigerposition ergeben sich Patch-Liste und
 * Fertig-/Ergebnis-Signal — ohne Store-Zugriffe im Bauch. Store-Lesen und
 * r3f-Events happen ausschließlich außen (scene/drag.ts); Snap kommt aus
 * snap.ts (#14), Starr-Transformation aus selection.ts (#15).
 */

/** Minimum width/depth when resizing via corner handles, meters (5 cm). */
export const MIN_FURNITURE_SIZE = 0.05;
/** Klick-vs-Drag-Schwelle in Metern: darunter zählt eine Bewegung als Klick. */
export const CLICK_THRESHOLD_M = 0.05;
/** Abstand Zeiger-Pivot, unterhalb dessen atan2 bedeutungslos ist (kein Fake-Winkel). */
export const PIVOT_EPS_M = 0.05;
/** Winkelraster des Drehgriffs, wenn Raster-Snap aktiv ist (15°). */
export const ROTATE_SNAP_RAD = Math.PI / 12;

/** Plan-Snapshot für eine Drag-Session (beim Start einmalig aus dem Store). */
export interface DragSnapshot {
  walls: Wall[];
  /** Live-Zustand des gezogenen Möbelstücks (resize ändert w/d/x/z) */
  furniture?: Furniture | null;
  /** aktuelle Auswahl (für Rubber-Band mit Shift additionsweise) */
  selectedIds: string[];
  snapEnabled: boolean;
  gridSize: number;
}

/** Snap-Policy eines Snapshots (einziger Ableitungspunkt). */
export const snapshotPolicy = (snap: DragSnapshot): SnapPolicy =>
  policyFrom({ snapEnabled: snap.snapEnabled, gridSize: snap.gridSize });

/** items + Source einer Starr-Operation (beim Drag-Start aufgelöst). */
export interface RigidSource {
  ids: string[];
  source: SelectionSource;
}

/** Drag-Zustand als Daten — eine Variante je Drag-Art. */
export type DragState =
  | { kind: 'group'; anchorId: string; sx: number; sz: number; shift: boolean; rigid: RigidSource }
  | { kind: 'point'; wallId: string; which: 'a' | 'b' | number }
  | { kind: 'wallDraw'; a: Vec2; down: Vec2; fromPending: boolean }
  | { kind: 'rubber'; x0: number; z0: number; shift: boolean }
  | { kind: 'rotate'; pivot: Vec2; a0: number | null; angle: number; rigid: RigidSource }
  | { kind: 'resize'; id: string; corner: number };

/** Ergebnis eines Steps: Plan-Patches plus optionale Vorschau/Winkel-Update. */
export interface StepResult {
  patches: SelectionPatch[];
  /** Vorschau-Zustand für den Store (pendingWall, rubberRect, hoverPoint) */
  view?: { pendingWall?: { a: Vec2; b: Vec2 } | null; rubberRect?: { x0: number; z0: number; x1: number; z1: number } | null; hoverPoint?: Vec2 };
  /** neuer Drehwinkel/Zustand für den Rotate-Drag (a0-Verankerung, Snap-Winkel) */
  rotate?: { a0: number | null; angle: number };
}

/** Was ein Drag beim Beenden hinterlässt (Fertig-Entscheidung). */
export type EndResult =
  | { kind: 'wallAdded'; a: Vec2; b: Vec2 }
  | { kind: 'pendingWall'; p: Vec2 }
  | { kind: 'pendingWallCleared' }
  | { kind: 'selection'; ids: string[]; additive: boolean }
  | { kind: 'selectionCleared' }
  | { kind: 'collapseTo'; id: string }
  | { kind: 'suppressClick' }
  | { kind: 'none' };

/* ---------- Gruppen-Verschieben ---------- */

export function stepGroup(d: Extract<DragState, { kind: 'group' }>, wx: number, wz: number, snap: DragSnapshot): StepResult {
  const delta = { x: wx - d.sx, z: wz - d.sz };
  const patches = moveEntities(d.rigid.ids, delta, d.rigid.source, snapshotPolicy(snap));
  return { patches };
}

/** Klick (ohne Bewegung) auf ein bereits ausgewähltes Objekt kollabiert die Auswahl darauf. */
export function endGroup(d: Extract<DragState, { kind: 'group' }>, up: Vec2, snap: DragSnapshot): EndResult {
  if (!d.shift && dist(up, { x: d.sx, z: d.sz }) <= CLICK_THRESHOLD_M && snap.selectedIds.length > 1) {
    return { kind: 'collapseTo', id: d.anchorId };
  }
  return { kind: 'none' };
}

/* ---------- Endpunkt-/Knick-Drag ---------- */

export function stepPoint(d: Extract<DragState, { kind: 'point' }>, wx: number, wz: number, snap: DragSnapshot): StepResult {
  const p = snapPoint({ x: wx, z: wz }, snapshotPolicy(snap));
  if (d.which === 'a' || d.which === 'b') {
    // Dock-Snap gegen die Endpunkte ANDERER Wände (excludeId: eigene Wand)
    const pt = dockEndpoint(p, wallEnds(snap.walls, d.wallId));
    return { patches: [{ id: d.wallId, wall: d.which === 'a' ? { a: pt } : { b: pt } }] };
  }
  const w = snap.walls.find((x) => x.id === d.wallId);
  if (!w) return { patches: [] };
  const pts = (w.points ?? []).map((old, i) => (i === d.which ? p : old));
  return { patches: [{ id: d.wallId, wall: { points: pts.length ? pts : undefined } }] };
}

/* ---------- Wand-Zeichnung (press-drag-release) ---------- */

export function stepWallDraw(d: Extract<DragState, { kind: 'wallDraw' }>, wx: number, wz: number, snap: DragSnapshot): StepResult {
  const b = dockEndpoint(snapPoint({ x: wx, z: wz }, snapshotPolicy(snap)), wallEnds(snap.walls));
  return { patches: [], view: { pendingWall: { a: d.a, b }, hoverPoint: b } };
}

export function endWallDraw(d: Extract<DragState, { kind: 'wallDraw' }>, up: Vec2, snap: DragSnapshot): EndResult {
  const ends = wallEnds(snap.walls);
  if (dist(up, d.a) > CLICK_THRESHOLD_M) return { kind: 'wallAdded', a: d.a, b: dockEndpoint(up, ends) };
  if (d.fromPending) {
    // reiner Klick bei bestehender Vorschau: abschließen oder abbrechen
    if (dist(d.down, d.a) > CLICK_THRESHOLD_M) return { kind: 'wallAdded', a: d.a, b: dockEndpoint(d.down, ends) };
    return { kind: 'pendingWallCleared' };
  }
  return { kind: 'pendingWall', p: dockEndpoint(d.down, ends) };
}

/* ---------- Gummiband-Auswahl ---------- */

export function stepRubber(d: Extract<DragState, { kind: 'rubber' }>, wx: number, wz: number, snap: DragSnapshot): StepResult {
  const p = snapPoint({ x: wx, z: wz }, snapshotPolicy(snap));
  return { patches: [], view: { rubberRect: { x0: d.x0, z0: d.z0, x1: p.x, z1: p.z } } };
}

export function endRubber(
  d: Extract<DragState, { kind: 'rubber' }>,
  up: Vec2,
  snap: DragSnapshot,
  plan: Plan
): EndResult {
  const r = normalizeRect({ x: d.x0, z: d.z0 }, up);
  if (r.maxX - r.minX < CLICK_THRESHOLD_M && r.maxZ - r.minZ < CLICK_THRESHOLD_M) {
    // als Klick auf freien Boden gewertet
    return d.shift ? { kind: 'none' } : { kind: 'selectionCleared' };
  }
  const hits = idsInRect(plan, r);
  return d.shift
    ? { kind: 'selection', ids: [...new Set([...snap.selectedIds, ...hits])], additive: true }
    : { kind: 'selection', ids: hits, additive: false };
}

/* ---------- Drehgriff ---------- */

/**
 * Winkel des Zeigers um den Pivot; Positionen auf dem Pivot selbst
 * (Distanz <= PIVOT_EPS_M) liefern null — atan2 wäre dort bedeutungslos und
 * würde einen Fake-Winkel einspeisen (Hot-Spot der alten Bug-Serie).
 */
export function pointerAngle(pivot: Vec2, wx: number, wz: number): number | null {
  if (Math.hypot(wx - pivot.x, wz - pivot.z) <= PIVOT_EPS_M) return null;
  return Math.atan2(wz - pivot.z, wx - pivot.x);
}

export function stepRotate(
  d: Extract<DragState, { kind: 'rotate' }>,
  wx: number,
  wz: number,
  snap: DragSnapshot
): StepResult {
  let a0 = d.a0;
  let angle = d.angle;
  const cur = pointerAngle(d.pivot, wx, wz);
  if (cur !== null) {
    if (a0 === null) a0 = cur; // erste sinnvolle Bewegung verankert den Startwinkel
    const raw = cur - a0;
    angle = snapshotPolicy(snap).enabled ? Math.round(raw / ROTATE_SNAP_RAD) * ROTATE_SNAP_RAD : raw;
  }
  const patches = rotateEntities(d.rigid.ids, angle, d.pivot, d.rigid.source);
  return { patches, rotate: { a0, angle } };
}

/* ---------- Eck-Skalierung ---------- */

export function stepResize(
  d: Extract<DragState, { kind: 'resize' }>,
  wx: number,
  wz: number,
  snap: DragSnapshot,
  shiftHeld: boolean
): StepResult {
  const f = snap.furniture;
  if (!f) return { patches: [] };
  const patch = resizeFromCorner(
    f,
    d.corner,
    { x: wx, z: wz },
    { proportional: shiftHeld, grid: snap.snapEnabled ? snap.gridSize : null, min: MIN_FURNITURE_SIZE }
  );
  return { patches: [{ id: d.id, furniture: patch }] };
}