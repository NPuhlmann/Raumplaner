import { describe, expect, it } from 'vitest';
import {
  CLICK_THRESHOLD_M,
  ROTATE_SNAP_RAD,
  endGroup,
  endRubber,
  endWallDraw,
  pointerAngle,
  snapshotPolicy,
  stepGroup,
  stepPoint,
  stepResize,
  stepRotate,
  stepRubber,
  stepWallDraw,
  type DragSnapshot,
} from './dragStep';


import type { RigidSource } from './dragStep';
import type { Door, Furniture, Vec2, Wall } from '../types';

const PREC = 9;

function mkWall(id: string, a: Vec2, b: Vec2, points?: Vec2[]): Wall {
  return { id, a, b, points };
}
function mkFurniture(id: string, x: number, z: number, w = 1, d = 1, rot = 0): Furniture {
  return { id, kind: 'tisch', x, z, rot, w, d, h: 1, label: id };
}
function mkDoor(id: string, x: number, z: number): Door {
  return { id, x, z, rot: 0, width: 0.9, swing: 1, hinge: 'start' };
}

function snapWith(over: Partial<DragSnapshot> = {}): DragSnapshot {
  return { walls: [], furniture: null, selectedIds: [], snapEnabled: true, gridSize: 0.1, ...over };
}

function expectVec(p: Vec2, x: number, z: number): void {
  expect(p.x).toBeCloseTo(x, PREC);
  expect(p.z).toBeCloseTo(z, PREC);
}

/* ---------- Klick vs. Drag-Schwelle ---------- */

describe('endWallDraw: Klick vs. Drag', () => {
  const d = { kind: 'wallDraw' as const, a: { x: 0, z: 0 }, down: { x: 0, z: 0 }, fromPending: false };

  it('Bewegung über der Schwelle (0,05 m): Wand wird angelegt', () => {
    const res = endWallDraw(d, { x: 0.06, z: 0 }, snapWith());
    expect(res.kind).toBe('wallAdded');
  });

  it('Bewegung unter der Schwelle: Klick startet die Zwei-Klick-Flows', () => {
    const res = endWallDraw(d, { x: CLICK_THRESHOLD_M - 0.001, z: 0 }, snapWith());
    expect(res.kind).toBe('pendingWall');
  });

  it('Klick bei bestehender Vorschau mit moved-Down: schließt die Wand ab', () => {
    const dp = { kind: 'wallDraw' as const, a: { x: 0, z: 0 }, down: { x: 0.3, z: 0 }, fromPending: true };
    const res = endWallDraw(dp, { x: 0.3, z: 0 }, snapWith());
    expect(res).toEqual({ kind: 'wallAdded', a: { x: 0, z: 0 }, b: { x: 0.3, z: 0 } });
  });

  it('Klick ohne Bewegung bei bestehender Vorschau: bricht ab', () => {
    const dp = { kind: 'wallDraw' as const, a: { x: 0, z: 0 }, down: { x: 0, z: 0 }, fromPending: true };
    expect(endWallDraw(dp, { x: 0, z: 0 }, snapWith()).kind).toBe('pendingWallCleared');
  });

  it('Endpunkt des neuen Walls dockt an andere Wand-Endpunkte', () => {
    const snap = snapWith({ walls: [mkWall('w0', { x: 1, z: 0 }, { x: 2, z: 0 })] });
    const res = endWallDraw(d, { x: 1.1, z: 0.05 }, snap);
    expect(res.kind).toBe('wallAdded');
    if (res.kind === 'wallAdded') expectVec(res.b, 1, 0);
  });
});

/* ---------- Rubber-Band-Auswahl ---------- */

describe('endRubber', () => {
  const plan = {
    walls: [mkWall('w', { x: 0, z: 0 }, { x: 1, z: 0 })],
    doors: [mkDoor('d', 0.5, 0.5)],
    dimensions: [],
    furniture: [mkFurniture('f', 0.2, 0.2)],
  };

  it('Rect über Objekten: selection mit allen Treffern (ohne Shift)', () => {
    const d = { kind: 'rubber' as const, x0: -1, z0: -1, shift: false };
    const res = endRubber(d, { x: 1, z: 1 }, snapWith(), plan);
    expect(res.kind).toBe('selection');
    if (res.kind === 'selection') {
      expect(res.additive).toBe(false);
      expect(new Set(res.ids)).toEqual(new Set(['w', 'd', 'f']));
    }
  });

  it('mit Shift: Auswahl wird additionsweise erweitert (bestehende ids bleiben)', () => {
    const d = { kind: 'rubber' as const, x0: -1, z0: -1, shift: true };
    const res = endRubber(d, { x: 0.3, z: 0.3 }, snapWith({ selectedIds: ['extern'] }), plan);
    expect(res.kind).toBe('selection');
    if (res.kind === 'selection') {
      expect(res.additive).toBe(true);
      expect(res.ids).toContain('extern');
      expect(res.ids).toContain('f');
    }
  });

  it('Mini-Rect (< 5cm): Klick auf freien Boden -> Auswahl cleared', () => {
    const d = { kind: 'rubber' as const, x0: 0, z0: 0, shift: false };
    expect(endRubber(d, { x: 0.01, z: 0.01 }, snapWith(), plan).kind).toBe('selectionCleared');
  });

  it('Mini-Rect mit Shift: nichts passiert', () => {
    const d = { kind: 'rubber' as const, x0: 0, z0: 0, shift: true };
    expect(endRubber(d, { x: 0.01, z: 0.01 }, snapWith(), plan).kind).toBe('none');
  });

  it('stepRubber liefert Vorschau-Rect vom Anchor zur gesnappten Zeigerposition', () => {
    const d = { kind: 'rubber' as const, x0: 0.05, z0: -0.04, shift: false };
    const res = stepRubber(d, 1.234, -0.876, snapWith());
    const r = res.view!.rubberRect!;
    // Anchor bleibt, wie er beim Start hereinkam; nur die Zeiger-Ecke wird gesnappt
    expect(r.x0).toBe(0.05);
    expect(r.z0).toBe(-0.04);
    expectVec({ x: r.x1, z: r.z1 }, 1.2, -0.9);
  });
});

/* ---------- Drehgriff-Drag ---------- */

describe('stepRotate + pointerAngle', () => {
  const source: RigidSource = {
    ids: ['f'],
    source: { walls: [], doors: [], furniture: [mkFurniture('f', 1, 0)] },
  };
  const base = { kind: 'rotate' as const, pivot: { x: 0, z: 0 }, a0: null as number | null, angle: 0, rigid: source };

  it('pointerAngle auf dem Pivot selbst: null (kein Fake-Winkel bei Distanz ~0)', () => {
    expect(pointerAngle({ x: 0, z: 0 }, 0.01, 0)).toBeNull();
    expect(pointerAngle({ x: 0, z: 0 }, 0, 0)).toBeNull();
  });

  it('Griff direkt auf dem Pivot: erster Schritt ändert den Winkel nicht', () => {
    const res = stepRotate(base, 0, 0, snapWith());
    expect(res.rotate!.a0).toBeNull();
    expect(res.rotate!.angle).toBe(0);
  });

  it('erste sinnvolle Bewegung verankert a0; subsequent follows around pivot', () => {
    let d = base;
    let res = stepRotate(d, 1, 0, snapWith()); // 0°
    d = { ...d, ...res.rotate! };
    expect(res.rotate!.a0).toBeCloseTo(0, PREC);
    // zeiger auf (0,1) -> 90° gegen den Uhrzeigersinn
    res = stepRotate(d, 0, 1, snapWith());
    expect(res.rotate!.angle).toBeCloseTo(Math.PI / 2, PREC);
  });

  it('15°-Raster bei aktivem Snap: 20°-Drehung wird auf 15° gerundet', () => {
    const source20 = { kind: 'rotate' as const, pivot: { x: 0, z: 0 }, a0: 0, angle: 0, rigid: source };
    // Zeiger bei 20°: cos/sin von 20°
    const rad = (20 * Math.PI) / 180;
    const res = stepRotate(source20, Math.cos(rad), Math.sin(rad), snapWith({ snapEnabled: true, gridSize: 0.1 }));
    expect(res.rotate!.angle).toBeCloseTo(ROTATE_SNAP_RAD, PREC); // 15°
  });

  it('Snap aus: Rohwinkel durchsticht', () => {
    const source20 = { kind: 'rotate' as const, pivot: { x: 0, z: 0 }, a0: 0, angle: 0, rigid: source };
    const rad = (20 * Math.PI) / 180;
    const res = stepRotate(source20, Math.cos(rad), Math.sin(rad), snapWith({ snapEnabled: false }));
    expect(res.rotate!.angle).toBeCloseTo(rad, PREC);
  });
});

describe('stepWallDraw', () => {
  it('liefert Vorschau pendingWall + hoverPoint, Endpunkt gedockt', () => {
    const walls = [mkWall('w0', { x: 2, z: 0 }, { x: 3, z: 0 })];
    const d = { kind: 'wallDraw' as const, a: { x: 0, z: 0 }, down: { x: 0, z: 0 }, fromPending: false };
    const res = stepWallDraw(d, 2.1, 0.03, snapWith({ walls }));
    expect(res.patches).toHaveLength(0);
    expectVec(res.view!.pendingWall!.b, 2, 0);
    expectVec(res.view!.hoverPoint!, 2, 0);
  });
});

/* ---------- Endpunkt-Drag mit Dock-Snap ---------- */

describe('stepPoint', () => {
  const walls = [mkWall('w0', { x: 0, z: 0 }, { x: 1, z: 0 }), mkWall('w1', { x: 5, z: 5 }, { x: 6, z: 5 })];

  it('Endpunkt dockt an Endpunkt einer anderen Wand (Radius 25cm)', () => {
    const d = { kind: 'point' as const, wallId: 'w0', which: 'b' as const };
    const res = stepPoint(d, 5.1, 4.95, snapWith({ walls }));
    const w = 'wall' in res.patches[0] ? res.patches[0].wall! : null;
    expectVec(w!.b!, 5, 5);
  });

  it('eigene Wand-Endpunkte docken nicht (excludeId)', () => {
    const d = { kind: 'point' as const, wallId: 'w0', which: 'b' as const };
    const res = stepPoint(d, 0.1, 0.05, snapWith({ walls }));
    const w = 'wall' in res.patches[0] ? res.patches[0].wall! : null;
    expectVec(w!.b!, 0.1, 0.1); // nur Grid-Snap, kein Dock auf w0.a
  });

  it('Knick-Punkt: kein Dock, nur Grid-Snap', () => {
    const wWall = mkWall('w2', { x: 0, z: 0 }, { x: 2, z: 0 }, [{ x: 1, z: 0.5 }]);
    const d = { kind: 'point' as const, wallId: 'w2', which: 0 };
    const res = stepPoint(d, 1.04, 0.47, snapWith({ walls: [...walls, wWall] }));
    const w = 'wall' in res.patches[0] ? res.patches[0].wall! : null;
    expect(w!.points).toHaveLength(1);
    expectVec(w!.points![0]!, 1, 0.5);
  });
});

/* ---------- Gruppen-Verschieben ---------- */

describe('stepGroup + endGroup', () => {
  const walls = [mkWall('w', { x: 0, z: 0 }, { x: 1, z: 0 })];
  const rigid: RigidSource = { ids: ['f', 'w'], source: { walls, doors: [], furniture: [mkFurniture('f', 2, 2)] } };

  it('alle Items folgen dem Delta, Snap quantisiert es', () => {
    const d = { kind: 'group' as const, anchorId: 'f', sx: 2, sz: 2, shift: false, rigid };
    const res = stepGroup(d, 2.63, 1.97, snapWith({ walls, snapEnabled: true, gridSize: 0.1 }));
    const byId = new Map(res.patches.map((p) => [p.id, p]));
    const f = 'furniture' in byId.get('f')! ? byId.get('f')!.furniture! : null;
    const w = 'wall' in byId.get('w')! ? byId.get('w')!.wall! : null;
    expectVec(f!, 2.6, 2);
    expectVec(w!.a!, 0.6, 0);
    expectVec(w!.b!, 1.6, 0);
  });

  it('endGroup: Bewegung unter Schwelle bei Mehrfachauswahl kollabiert auf Anker', () => {
    const d = { kind: 'group' as const, anchorId: 'f', sx: 2, sz: 2, shift: false, rigid };
    expect(endGroup(d, { x: 2.01, z: 2 }, snapWith({ walls, selectedIds: ['f', 'w'] }))).toEqual({ kind: 'collapseTo', id: 'f' });
  });

  it('endGroup: mit Shift kollabiert die Auswahl nicht', () => {
    const d = { kind: 'group' as const, anchorId: 'f', sx: 2, sz: 2, shift: true, rigid };
    expect(endGroup(d, { x: 2, z: 2 }, snapWith({ walls, selectedIds: ['f', 'w'] })).kind).toBe('none');
  });
});

/* ---------- Eck-Skalierung ---------- */

describe('stepResize', () => {
  it('skaliert über resizeFromCorner mit Live-Snapshot und Grid', () => {
    const f = mkFurniture('f', 0, 0, 2, 1);
    const d = { kind: 'resize' as const, id: 'f', corner: 2 };
    const res = stepResize(d, 5, 5, snapWith({ furniture: f, gridSize: null }), false);
    expect(res.patches).toHaveLength(1);
    const p = 'furniture' in res.patches[0] ? res.patches[0].furniture! : null;
    // Anker-Eck (-1,-0.5) bleibt fix: Zeiger (5,5) => w = 5-(-1) = 6, d = 5-(-0.5) = 5.5
    expect(p!.w).toBeCloseTo(6, PREC);
    expect(p!.d).toBeCloseTo(5.5, PREC);
  });

  it('Shift skaliert proportional', () => {
    const f = mkFurniture('f', 0, 0, 2, 1);
    const d = { kind: 'resize' as const, id: 'f', corner: 2 };
    const res = stepResize(d, 6, 5.4, snapWith({ furniture: f, gridSize: 0.1 }), true);
    const p = 'furniture' in res.patches[0] ? res.patches[0].furniture! : null;
    expect(p!.w / p!.d).toBeCloseTo(2, PREC);
  });

  it('Snapshot ohne furniture: keine Patches', () => {
    const d = { kind: 'resize' as const, id: 'f', corner: 2 };
    expect(stepResize(d, 5, 5, snapWith(), false).patches).toHaveLength(0);
  });
});

describe('snapshotPolicy', () => {
  it('bildet Snapshot-Felder auf die Snap-Policy ab', () => {
    expect(snapshotPolicy(snapWith({ snapEnabled: false, gridSize: 0.5 }))).toEqual({ enabled: false, grid: 0.5 });
  });
});