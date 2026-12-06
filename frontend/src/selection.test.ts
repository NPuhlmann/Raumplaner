import { describe, expect, it } from 'vitest';
import { applyPatches, moveEntities, resolveAll, resolveIds, rotateEntities, rotationPivot, selectionCentroid } from './selection';
import type { SelectionSource } from './selection';
import { dist } from './geometry';
import type { Door, Furniture, Vec2, Wall } from './types';

const PREC = 9;

function mkFurniture(id: string, x: number, z: number, w = 1, d = 1, rot = 0): Furniture {
  return { id, kind: 'tisch', x, z, rot, w, d, h: 1, label: id };
}
function mkDoor(id: string, x: number, z: number, rot = 0): Door {
  return { id, x, z, rot, width: 0.9, swing: 1, hinge: 'start' };
}
function mkWall(id: string, a: Vec2, b: Vec2, points?: Vec2[]): Wall {
  return { id, a, b, points };
}

const source: SelectionSource = {
  walls: [mkWall('w', { x: 0, z: 0 }, { x: 4, z: 0 }, [{ x: 2, z: 1 }])],
  doors: [mkDoor('d', 1, 1, Math.PI / 4)],
  furniture: [mkFurniture('f', 3, 3)],
};

function expectVec(p: Vec2, x: number, z: number): void {
  expect(p.x).toBeCloseTo(x, PREC);
  expect(p.z).toBeCloseTo(z, PREC);
}

describe('resolveIds / resolveAll', () => {
  it('typed resolve: Wand, Tür, Möbel korrekt klassifiziert', () => {
    const r = resolveIds(['w', 'd', 'f', 'gibt-es-nicht'], source);
    expect(r).toEqual([
      { id: 'w', kind: 'wall' },
      { id: 'd', kind: 'door' },
      { id: 'f', kind: 'furniture' },
    ]);
  });

  it('resolveAll liefert die vollständigen Entities, unbekannte ids entfallen', () => {
    const all = resolveAll(['f', 'x'], source);
    expect(all).toHaveLength(1);
    expect(all[0].kind).toBe('furniture');
  });
});

describe('rotationPivot (Pivot-Regel aus dem Glossar)', () => {
  it('Einzelobjekt: eigener Mittelpunkt (Möbel)', () => {
    expectVec(rotationPivot(['f'], source)!, 3, 3);
  });

  it('Einzelobjekt: eigener Mittelpunkt (Wand = Mitte der Strecke)', () => {
    expectVec(rotationPivot(['w'], source)!, 2, 0);
  });

  it('Einzelobjekt: Tür-Mittelpunkt', () => {
    expectVec(rotationPivot(['d'], source)!, 1, 1);
  });

  it('Mehrfachauswahl: Schwerpunkt der Auswahl', () => {
    const p = rotationPivot(['f', 'd'], source)!;
    expectVec(p, 2, 2);
    const c = selectionCentroid(['f', 'd'], source)!; expectVec(p, c.x, c.z);
  });

  it('leere Auswahl -> null', () => {
    expect(rotationPivot([], source)).toBeNull();
  });
});

describe('selectionCentroid', () => {
  it('Mittelwert aller Eckpunkte von Wänden + Mittelpunkte von Möbeln/Türen', () => {
    const s: SelectionSource = {
      walls: [mkWall('w', { x: 0, z: 0 }, { x: 2, z: 0 })],
      doors: [],
      furniture: [mkFurniture('f', 2, 2)],
    };
    // Wand liefert 2 Punkte (0,0)+(2,0), Möbel 1 Punkt (2,2): Centroid (4/3, 2/3)
    const c = selectionCentroid(['w', 'f'], s)!;
    expect(c.x).toBeCloseTo(4 / 3, PREC);
    expect(c.z).toBeCloseTo(2 / 3, PREC);
  });

  it('leere Auswahl -> null', () => {
    expect(selectionCentroid([], { walls: [], doors: [], furniture: [] })).toBeNull();
  });
});

describe('moveEntities', () => {
  it('gemischte Auswahl (Wand + Tür + Möbel) verschiebt starr um dasselbe Delta', () => {
    const delta = { x: 1.5, z: -2 };
    const patches = moveEntities(['w', 'd', 'f'], delta, source);
    expect(patches).toHaveLength(3);
    const w = patches.find((p) => p.id === 'w')!;
    const wall = 'wall' in w ? w.wall : null;
    expectVec(wall!.a!, 1.5, -2);
    expectVec(wall!.b!, 5.5, -2);
    const d = patches.find((p) => p.id === 'd')!;
    expectVec(('door' in d ? d.door : null)!, 2.5, -1);
    const f = patches.find((p) => p.id === 'f')!;
    expectVec(('furniture' in f ? f.furniture : null)!, 4.5, 1);
  });

  it('mit Snap-Policy wird das Delta quantisiert (Raster 0,5 m)', () => {
    const patches = moveEntities(['f'], { x: 0.62, z: 0.63 }, source, { enabled: true, grid: 0.5 });
    expectVec(('furniture' in patches[0] ? patches[0].furniture : null)!, 3.5, 3.5);
  });

  it('ohne Policy: Delta durchsticht unverändert', () => {
    const patches = moveEntities(['f'], { x: 0.62, z: 0.63 }, source);
    expectVec(('furniture' in patches[0] ? patches[0].furniture : null)!, 3.62, 3.63);
  });
});

describe('rotateEntities (Starr-Rotation)', () => {
  it('Einzelobjekt rotiert um eigenen Mittelpunkt: Position bleibt, rot wächst', () => {
    const patches = rotateEntities(['f'], Math.PI / 2, { x: 3, z: 3 }, source);
    const f = 'furniture' in patches[0] ? patches[0].furniture! : null;
    expectVec(f!, 3, 3);
    expect(f!.rot).toBeCloseTo(Math.PI / 2, PREC);
  });

  it('Mehrfachauswahl: relative Abstände bleiben erhalten (starr)', () => {
    const ids = ['f', 'd'];
    const before = dist({ x: source.furniture[0].x, z: source.furniture[0].z }, { x: source.doors[0].x, z: source.doors[0].z });
    const patches = rotateEntities(ids, 0.7, rotationPivot(ids, source)!, source);
    const f = patches.find((p) => p.id === 'f')!;
    const d = patches.find((p) => p.id === 'd')!;
    const after = dist(('furniture' in f ? f.furniture : null) as Vec2, ('door' in d ? d.door : null) as Vec2);
    expect(after).toBeCloseTo(before, PREC);
    // jede eigene Rotation wächst um denselben Winkel
    expect(('furniture' in f ? f.furniture! : null).rot).toBeCloseTo(0 + 0.7, PREC);
    expect(('door' in d ? d.door! : null).rot).toBeCloseTo(Math.PI / 4 + 0.7, PREC);
  });

  it('Wand rotiert starr inkl. Knick-Punkten', () => {
    const patches = rotateEntities(['w'], Math.PI / 2, { x: 0, z: 0 }, source);
    const wall = ('wall' in patches[0] ? patches[0].wall : null)!;
    expectVec(wall.a!, 0, 0); // Drehpunkt selbst bleibt
    expectVec(wall.b!, 0, 4);
    expect(wall.points).toHaveLength(1);
    expectVec(wall.points![0]!, -1, 2);
  });

  it('0-Rotation ändert nichts', () => {
    const patches = rotateEntities(['f', 'w', 'd'], 0, { x: 3, z: 3 }, source);
    for (const p of patches) {
      if ('furniture' in p) { expectVec(p.furniture!, 3, 3); expect(p.furniture!.rot).toBe(0); }
      if ('door' in p) { expectVec(p.door!, 1, 1); expect(p.door!.rot).toBeCloseTo(Math.PI / 4, PREC); }
      if ('wall' in p) { expectVec(p.wall!.a!, 0, 0); expectVec(p.wall!.b!, 4, 0); }
    }
  });
});

describe('applyPatches', () => {
  it('leitet jeden Patch an den richtigen Update-Kanal weiter', () => {
    const seen: [string, Record<string, unknown>][] = [];
    const update = (id: string, patch: Record<string, unknown>) => seen.push([id, patch]);
    applyPatches(
      [
        { id: 'w', wall: { a: { x: 1, z: 2 } } },
        { id: 'd', door: { x: 3 } },
        { id: 'f', furniture: { z: 4 } },
      ],
      update
    );
    expect(seen).toHaveLength(3);
    expect(seen.map(([id]) => id)).toEqual(['w', 'd', 'f']);
  });
});