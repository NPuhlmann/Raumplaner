import { rotateAround, rotateWallAround, wallPoints } from './geometry';
import { snapDelta, type SnapPolicy } from './snap';
import type { Door, Furniture, Plan, Vec2, Wall } from './types';

/**
 * Selektions-Modul (Issue #15): alles, was auf eine (Mehrfach)Auswahl wirkt,
 * läuft über ein kleines Interface —
 *   resolveIds / resolveAll   IDs auflösen (einmalig statt fünf kopierter
 *                             Aufloesungs-Dupletts "erst Möbel, dann Tür,
 *                             dann Wand suchen")
 *   rotationPivot             die Pivot-Regel aus dem Glossar an EINEM Ort
 *                             (Einzelobjekt: eigener Mittelpunkt;
 *                             Mehrfachauswahl: Schwerpunkt)
 *   moveEntities              Verschieben (inkl. optionaler Snap-Policy)
 *   rotateEntities            Starr-Rotation um einen Pivot
 *
 * Die Mutationen laufen über Patches, die der Aufrufer in den Store schreibt
 * (`apply(patches)`): das Modul selbst ist pure und headless testbar. Eine
 * Regeländerung (z.B. Pivot an Eckpunkt) ist ein Eingriff an einer Naht.
 */

/** Welcher Entity-Arten-Typ eine id gehört (Auflösungs-Ergebnis). */
export type SelectionKind = 'wall' | 'door' | 'furniture';

/** Aufgelöste Entity mit ihrem Typ — Basis für alle Selektions-Operationen. */
export type ResolvedEntity =
  | { kind: 'wall'; id: string; wall: Wall }
  | { kind: 'door'; id: string; door: Door }
  | { kind: 'furniture'; id: string; furniture: Furniture };

/** Patch je Entity-Typ, wie von den Store-Update- Helfern erwartet. */
export type SelectionPatch =
  | { id: string; wall: Partial<Wall> }
  | { id: string; door: Partial<Door> }
  | { id: string; furniture: Partial<Furniture> };

/** Nur die Felder, die die Selektions-Mathe braucht (Store-Teilmenge). */
export type SelectionSource = Pick<Plan, 'walls' | 'doors' | 'furniture'>;

/** IDs auflösen: id -> Typ ('wall' | 'door' | 'furniture'), unbekannte IDs entfallen. */
export function resolveIds(ids: string[], source: SelectionSource): { id: string; kind: SelectionKind }[] {
  const out: { id: string; kind: SelectionKind }[] = [];
  const wallIds = new Set(source.walls.map((w) => w.id));
  const doorIds = new Set(source.doors.map((d) => d.id));
  const furnitureIds = new Set(source.furniture.map((f) => f.id));
  for (const id of ids) {
    if (wallIds.has(id)) out.push({ id, kind: 'wall' });
    else if (doorIds.has(id)) out.push({ id, kind: 'door' });
    else if (furnitureIds.has(id)) out.push({ id, kind: 'furniture' });
  }
  return out;
}

/** Alle ausgewählten Entities vollständig auflösen (reihenfest: Wand, Tür, Möbel je id). */
export function resolveAll(ids: string[], source: SelectionSource): ResolvedEntity[] {
  const out: ResolvedEntity[] = [];
  for (const id of ids) {
    const w = source.walls.find((x) => x.id === id);
    if (w) { out.push({ kind: 'wall', id, wall: w }); continue; }
    const d = source.doors.find((x) => x.id === id);
    if (d) { out.push({ kind: 'door', id, door: d }); continue; }
    const f = source.furniture.find((x) => x.id === id);
    if (f) out.push({ kind: 'furniture', id, furniture: f });
  }
  return out;
}

/** Schwerpunkt (Mittel der Vertex-/Mittelpunkt-Lagen) aller ids; null bei leerer Auswahl. */
export function selectionCentroid(ids: string[], source: SelectionSource): Vec2 | null {
  let sx = 0, sz = 0, n = 0;
  const visit = (x: number, z: number) => { sx += x; sz += z; n++; };
  for (const e of resolveAll(ids, source)) {
    if (e.kind === 'wall') {
      for (const p of wallPoints(e.wall)) visit(p.x, p.z);
    } else if (e.kind === 'door') {
      visit(e.door.x, e.door.z);
    } else {
      visit(e.furniture.x, e.furniture.z);
    }
  }
  return n === 0 ? null : { x: sx / n, z: sz / n };
}

/**
 * Pivot-Regel (Glossar "Pivot"): Einzelobjekt rotiert um seinen eigenen
 * Mittelpunkt, Mehrfachauswahl starr um den Schwerpunkt der Auswahl.
 */
export function rotationPivot(ids: string[], source: SelectionSource): Vec2 | null {
  if (ids.length === 1) {
    const [e] = resolveAll(ids, source);
    if (!e) return null;
    if (e.kind === 'wall') return { x: (e.wall.a.x + e.wall.b.x) / 2, z: (e.wall.a.z + e.wall.b.z) / 2 };
    if (e.kind === 'door') return { x: e.door.x, z: e.door.z };
    return { x: e.furniture.x, z: e.furniture.z };
  }
  return selectionCentroid(ids, source);
}

/**
 * Verschieben: Patches, die jede id um `delta` verschiebt. Wände verschieben
 * beide Enden starr, Türen/Möbel ihren Mittelpunkt. `policy` quantisiert das
 * Delta (Snap-Policy, Issue #14) — Positions-Snap der Einzel-Punkte passiert
 * beim Aufrufer (Snap-Modul), hier wird nur das Auswahl-Delta gesnappt.
 */
export function moveEntities(ids: string[], delta: Vec2, source: SelectionSource, policy?: SnapPolicy): SelectionPatch[] {
  const d = policy ? snapDelta(delta, policy) : delta;
  return resolveAll(ids, source).map((e) => {
    if (e.kind === 'wall') {
      return {
        id: e.id,
        wall: {
          a: { x: e.wall.a.x + d.x, z: e.wall.a.z + d.z },
          b: { x: e.wall.b.x + d.x, z: e.wall.b.z + d.z },
        },
      };
    }
    if (e.kind === 'door') return { id: e.id, door: { x: e.door.x + d.x, z: e.door.z + d.z } };
    return { id: e.id, furniture: { x: e.furniture.x + d.x, z: e.furniture.z + d.z } };
  });
}

/**
 * Starr-Rotation um `pivot`: Positionen orbitieren den Pivot, jede eigene
 * Rotation wächst um denselben Winkel — relative Abstände und Winkel bleiben
 * erhalten (Glossar "Mehrfachauswahl"). Wand-Geometrie (inkl. Knick-Punkte)
 * rotiert starr über rotateWallAround.
 */
export function rotateEntities(ids: string[], rad: number, pivot: Vec2, source: SelectionSource): SelectionPatch[] {
  return resolveAll(ids, source).map((e) => {
    if (e.kind === 'wall') return { id: e.id, wall: rotateWallAround(e.wall, rad, pivot) };
    if (e.kind === 'door') {
      return {
        id: e.id,
        door: { ...rotateAround({ x: e.door.x, z: e.door.z }, rad, pivot), rot: e.door.rot + rad },
      };
    }
    return {
      id: e.id,
      furniture: { ...rotateAround({ x: e.furniture.x, z: e.furniture.z }, rad, pivot), rot: e.furniture.rot + rad },
    };
  });
}

/** Patches auf den Store anwenden (einziger Store-Kontakt des Moduls-Konsumenten). */
export function applyPatches(patches: SelectionPatch[], update: (id: string, patch: Record<string, unknown>) => void): void {
  for (const p of patches) {
    if ('wall' in p) update(p.id, p.wall);
    else if ('door' in p) update(p.id, p.door);
    else update(p.id, p.furniture);
  }
}