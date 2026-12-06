import { describe, it, expect } from 'vitest';
import {
  obbCorners,
  overlappingIds,
  closestOnSegment,
  wallPoints,
  wallLength,
  scaleWall,
  rotateWall,
  rotateAround,
  rotateWallAround,
  selectionCentroid,
  rotationPivot,
  closestOnWalls,
  normalizeRect,
  pointInRect,
  segmentIntersectsRect,
  idsInRect,
  resizeFromCorner,
} from './geometry';
import type { Furniture, Plan, Vec2, Wall } from './types';

const PREC = 10; // Nachkommastellen für Float-Vergleiche
const SQRT2 = Math.SQRT2;

function mkFurniture(id: string, x: number, z: number, w: number, d: number, rot = 0): Furniture {
  return { id, kind: 'tisch', x, z, rot, w, d, h: 1, label: id };
}

function expectVec(p: Vec2, x: number, z: number): void {
  expect(p.x).toBeCloseTo(x, PREC);
  expect(p.z).toBeCloseTo(z, PREC);
}

describe('obbCorners', () => {
  it('AABB ohne Rotation: 4 Ecken in lokaler Reihenfolge', () => {
    const cs = obbCorners(mkFurniture('f', 2, 3, 4, 2, 0));
    expect(cs).toHaveLength(4);
    expectVec(cs[0], 0, 2);
    expectVec(cs[1], 4, 2);
    expectVec(cs[2], 4, 4);
    expectVec(cs[3], 0, 4);
  });

  it('rot 90°: Ecken vertauscht (w und d tauschen die Achsen)', () => {
    const cs = obbCorners(mkFurniture('f', 2, 3, 4, 2, Math.PI / 2));
    expectVec(cs[0], 3, 1);
    expectVec(cs[1], 3, 5);
    expectVec(cs[2], 1, 5);
    expectVec(cs[3], 1, 1);
  });

  it('rot 45°: Quadrat wird zum Diamanten (Ecken auf den Achsen, Abstand √2)', () => {
    const cs = obbCorners(mkFurniture('f', 0, 0, 2, 2, Math.PI / 4));
    expectVec(cs[0], 0, -SQRT2);
    expectVec(cs[1], SQRT2, 0);
    expectVec(cs[2], 0, SQRT2);
    expectVec(cs[3], -SQRT2, 0);
  });
});

describe('overlappingIds', () => {
  it('zwei axis-aligned Rechtecke überlappen -> beide ids in der Menge', () => {
    const ids = overlappingIds([mkFurniture('a', 0, 0, 2, 2), mkFurniture('b', 1, 0, 2, 2)]);
    expect(ids).toEqual(new Set(['a', 'b']));
  });

  it('weit getrennte Rechtecke -> leere Menge', () => {
    const ids = overlappingIds([mkFurniture('a', 0, 0, 2, 2), mkFurniture('b', 10, 0, 2, 2)]);
    expect(ids.size).toBe(0);
  });

  it('rot 45°: Diamant schneidet Quadrat -> SAT meldet Overlap', () => {
    // Diamant-Mitte (2,0): linke Ecke bei (2-√2, 0) liegt innen im Quadrat [-1,1]²
    const ids = overlappingIds([
      mkFurniture('a', 0, 0, 2, 2),
      mkFurniture('b', 2, 0, 2, 2, Math.PI / 4),
    ]);
    expect(ids).toEqual(new Set(['a', 'b']));
  });

  it('rot 45°: AABBs überlappen, OBBs sind per SAT getrennt -> leere Menge', () => {
    // Diamant bei (1.8,1.8): AABB schneidet [-1,1]², Kante x+z=2.186 trennt aber strikt
    const ids = overlappingIds([
      mkFurniture('a', 0, 0, 2, 2),
      mkFurniture('b', 1.8, 1.8, 2, 2, Math.PI / 4),
    ]);
    expect(ids.size).toBe(0);
  });

  it('Kante-an-Kante nur berührend: strikte `<`-Trennung -> Berührung zählt als Overlap', () => {
    // a: x∈[-1,1], b: x∈[1,3] — gemeinsame Kante x=1; maxA < minB ist strikt, also keine Trennung
    const ids = overlappingIds([mkFurniture('a', 0, 0, 2, 2), mkFurniture('b', 2, 0, 2, 2)]);
    expect(ids).toEqual(new Set(['a', 'b']));
  });

  it('nur die überlappenden Paare landen in der Menge', () => {
    const ids = overlappingIds([
      mkFurniture('a', 0, 0, 2, 2),
      mkFurniture('b', 1, 0, 2, 2),
      mkFurniture('c', 10, 10, 2, 2),
    ]);
    expect(ids).toEqual(new Set(['a', 'b']));
  });
});

describe('closestOnSegment', () => {
  const a: Vec2 = { x: 0, z: 0 };
  const b: Vec2 = { x: 4, z: 0 };

  it('Punkt über der Mitte -> t=0.5', () => {
    const r = closestOnSegment({ x: 2, z: 1 }, a, b);
    expect(r.t).toBeCloseTo(0.5, PREC);
    expectVec(r.point, 2, 0);
    expect(r.distance).toBeCloseTo(1, PREC);
  });

  it('Punkt jenseits von a -> t=0', () => {
    const r = closestOnSegment({ x: -1, z: 0 }, a, b);
    expect(r.t).toBe(0);
    expectVec(r.point, 0, 0);
    expect(r.distance).toBeCloseTo(1, PREC);
  });

  it('Punkt jenseits von b -> t=1', () => {
    const r = closestOnSegment({ x: 6, z: 0 }, a, b);
    expect(r.t).toBe(1);
    expectVec(r.point, 4, 0);
    expect(r.distance).toBeCloseTo(2, PREC);
  });

  it('schiefer Punkt: Lotfußpunkt und Distanz korrekt', () => {
    const r = closestOnSegment({ x: 2, z: 3 }, a, b);
    expect(r.t).toBeCloseTo(0.5, PREC);
    expectVec(r.point, 2, 0);
    expect(r.distance).toBeCloseTo(3, PREC);
  });

  it('degeneriertes Segment (a=b) -> Punkt a, t=0', () => {
    const r = closestOnSegment({ x: 4, z: 5 }, { x: 1, z: 1 }, { x: 1, z: 1 });
    expect(r.t).toBe(0);
    expectVec(r.point, 1, 1);
    expect(r.distance).toBeCloseTo(5, PREC);
  });
});

describe('wallPoints / wallLength', () => {
  it('ohne points: [a, b]', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 } };
    expect(wallPoints(w)).toEqual([{ x: 0, z: 0 }, { x: 4, z: 0 }]);
    expect(wallLength(w)).toBeCloseTo(4, PREC);
  });

  it('mit Knick: alle Stützstellen in Reihenfolge, Länge summiert sich', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 }, points: [{ x: 2, z: 1 }] };
    expect(wallPoints(w)).toEqual([{ x: 0, z: 0 }, { x: 2, z: 1 }, { x: 4, z: 0 }]);
    expect(wallLength(w)).toBeCloseTo(2 * Math.sqrt(5), PREC);
  });
});

describe('scaleWall', () => {
  const straight: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 } };
  const kinked: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 }, points: [{ x: 2, z: 1 }] };

  it('skaliert einfache Wand ab a auf neue Länge', () => {
    const r = scaleWall(straight, 8);
    expectVec(r.a, 0, 0);
    expectVec(r.b, 8, 0);
    expect(r.points).toBeUndefined();
  });

  it('skaliert alle Punkte proportional ab a (Form bleibt erhalten)', () => {
    const newLen = wallLength(kinked) * 2;
    const r = scaleWall(kinked, newLen);
    expectVec(r.a, 0, 0);
    expect(r.points).toHaveLength(1);
    expectVec(r.points![0], 4, 2);
    expectVec(r.b, 8, 0);
    // Ergebnis hat exakt die gewünschte Länge
    expect(wallLength({ id: 'r', ...r })).toBeCloseTo(newLen, PREC);
  });

  it('newLen <= 0 -> unverändert', () => {
    expect(scaleWall(kinked, 0)).toEqual({ a: kinked.a, b: kinked.b, points: kinked.points });
    expect(scaleWall(kinked, -3)).toEqual({ a: kinked.a, b: kinked.b, points: kinked.points });
  });

  it('Wand mit Länge 0 -> unverändert', () => {
    const zero: Wall = { id: 'w', a: { x: 1, z: 1 }, b: { x: 1, z: 1 } };
    expect(scaleWall(zero, 5)).toEqual({ a: zero.a, b: zero.b, points: zero.points });
  });
});

describe('rotateWall', () => {
  it('Drehung um 90° um den Midpoint: Länge bleibt, Richtung dreht mit', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 } };
    const r = rotateWall(w, Math.PI / 2);
    expectVec(r.a, 2, -2);
    expectVec(r.b, 2, 2);
    expect(r.points).toBeUndefined();
    expect(wallLength({ id: 'r', ...r })).toBeCloseTo(4, PREC);
  });

  it('interior points rotieren mit (Knick bleibt Knick)', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 }, points: [{ x: 2, z: 1 }] };
    const r = rotateWall(w, Math.PI / 2);
    expectVec(r.a, 2, -2);
    expectVec(r.b, 2, 2);
    expect(r.points).toHaveLength(1);
    expectVec(r.points![0], 1, 0);
    expect(wallLength({ id: 'r', ...r })).toBeCloseTo(wallLength(w), PREC);
  });

  it('rot 0 -> unverändert', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 }, points: [{ x: 2, z: 1 }] };
    const r = rotateWall(w, 0);
    expectVec(r.a, 0, 0);
    expectVec(r.b, 4, 0);
    expectVec(r.points![0], 2, 1);
  });
});

describe('rotateAround', () => {
  it('90° um den Ursprung: (1,0) -> (0,1)', () => {
    const r = rotateAround({ x: 1, z: 0 }, Math.PI / 2, { x: 0, z: 0 });
    expectVec(r, 0, 1);
  });

  it('Punkt auf dem Pivot bleibt unverändert', () => {
    const r = rotateAround({ x: 2, z: 3 }, 1.23, { x: 2, z: 3 });
    expectVec(r, 2, 3);
  });

  it('Abstand zum Pivot bleibt erhalten (starre Rotation)', () => {
    const pivot = { x: 1, z: 1 };
    const p = { x: 4, z: 5 };
    const r = rotateAround(p, 0.7, pivot);
    expect(Math.hypot(r.x - pivot.x, r.z - pivot.z)).toBeCloseTo(Math.hypot(p.x - pivot.x, p.z - pivot.z), PREC);
  });
});

describe('selectionCentroid', () => {
  it('Mittelwert aller Eckpunkte von Wänden + Mittelpunkte von Möbeln/Türen', () => {
    const plan = {
      walls: [{ id: 'w', a: { x: 0, z: 0 }, b: { x: 2, z: 0 } }],
      doors: [],
      furniture: [{ id: 'f', x: 2, z: 2 }],
    };
    // Wand contributes 2 points (0,0)+(2,0), furniture 1 point (2,2): centroid (4/3, 2/3)
    const c = selectionCentroid(['w', 'f'], plan)!;
    expect(c.x).toBeCloseTo(4 / 3, PREC);
    expect(c.z).toBeCloseTo(2 / 3, PREC);
  });

  it('leere Auswahl -> null', () => {
    expect(selectionCentroid([], { walls: [], doors: [], furniture: [] })).toBeNull();
  });
});

describe('rotationPivot', () => {
  const plan = {
    walls: [{ id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 2 } }],
    doors: [{ id: 'd', x: 1, z: 1 }],
    furniture: [mkFurniture('f', 3, 3, 1, 1)],
  };

  it('einzeln: eigener Mittelpunkt (Möbel)', () => {
    expectVec(rotationPivot(['f'], plan)!, 3, 3);
  });

  it('einzeln: eigener Mittelpunkt (Wand = Mitte der Strecke)', () => {
    expectVec(rotationPivot(['w'], plan)!, 2, 1);
  });

  it('einzeln: Tür-Mittelpunkt', () => {
    expectVec(rotationPivot(['d'], plan)!, 1, 1);
  });

  it('mehrfach: Centroid der Auswahl (wie selectionCentroid)', () => {
    const p = rotationPivot(['f', 'w'], plan)!;
    const c = selectionCentroid(['f', 'w'], plan)!;
    expectVec(p, c.x, c.z);
  });

  it('leere Auswahl -> null', () => {
    expect(rotationPivot([], plan)).toBeNull();
  });
});

describe('rotateWallAround', () => {
  it('Rotation um fremden Pivot erhält Länge und Form', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 }, points: [{ x: 2, z: 1 }] };
    const pivot = { x: 5, z: 5 };
    const r = rotateWallAround(w, Math.PI / 2, pivot);
    expect(wallLength({ id: 'r', ...r })).toBeCloseTo(wallLength(w), PREC);
    // a=(0,0) um (5,5) um 90°: dx=-5,dz=-5 -> (5+5, 5-5) = (10, 0)
    expectVec(r.a, 10, 0);
  });

  it('rotateWall == rotateWallAround mit eigenem Mittelpunkt', () => {
    const w: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 2 } };
    const mid = { x: 2, z: 1 };
    const r1 = rotateWall(w, 0.9);
    const r2 = rotateWallAround(w, 0.9, mid);
    expect(r1.a.x).toBeCloseTo(r2.a.x, PREC);
    expect(r1.a.z).toBeCloseTo(r2.a.z, PREC);
    expect(r1.b.x).toBeCloseTo(r2.b.x, PREC);
    expect(r1.b.z).toBeCloseTo(r2.b.z, PREC);
  });
});

describe('closestOnWalls', () => {
  const wall: Wall = { id: 'w', a: { x: 0, z: 0 }, b: { x: 4, z: 0 } };

  it('Punkt nahe der Wand -> Hit mit point/angle/segLen', () => {
    const hit = closestOnWalls({ x: 2, z: 0.3 }, [wall], 0.5);
    expect(hit).not.toBeNull();
    expect(hit!.wall).toBe(wall);
    expectVec(hit!.point, 2, 0);
    expect(hit!.angle).toBeCloseTo(0, PREC);
    expect(hit!.segLen).toBeCloseTo(4, PREC);
    expect(hit!.distance).toBeCloseTo(0.3, PREC);
  });

  it('Punkt außerhalb von maxDist -> null', () => {
    expect(closestOnWalls({ x: 2, z: 2 }, [wall], 0.5)).toBeNull();
  });

  it('Distanz genau == maxDist zählt noch als Hit', () => {
    const hit = closestOnWalls({ x: 2, z: 0.5 }, [wall], 0.5);
    expect(hit).not.toBeNull();
    expect(hit!.distance).toBeCloseTo(0.5, PREC);
  });

  it('Polyline mit Knick: Punkt nahe zweitem Segment -> dessen Winkel', () => {
    const lw: Wall = { id: 'lw', a: { x: 0, z: 0 }, b: { x: 4, z: 3 }, points: [{ x: 4, z: 0 }] };
    const hit = closestOnWalls({ x: 4.2, z: 1.5 }, [lw], 0.5);
    expect(hit).not.toBeNull();
    expectVec(hit!.point, 4, 1.5);
    expect(hit!.angle).toBeCloseTo(Math.PI / 2, PREC);
    expect(hit!.segLen).toBeCloseTo(3, PREC);
    expect(hit!.distance).toBeCloseTo(0.2, PREC);
  });

  it('bei mehreren Wänden gewinnt die nächstgelegene', () => {
    const far: Wall = { id: 'far', a: { x: 0, z: 4 }, b: { x: 4, z: 4 } };
    const hit = closestOnWalls({ x: 2, z: 0.4 }, [far, wall], 5);
    expect(hit).not.toBeNull();
    expect(hit!.wall).toBe(wall);
  });
});

describe('normalizeRect / pointInRect', () => {
  it('vertauschte Ecken werden normalisiert', () => {
    expect(normalizeRect({ x: 4, z: 3 }, { x: 1, z: -1 })).toEqual({
      minX: 1,
      minZ: -1,
      maxX: 4,
      maxZ: 3,
    });
  });

  it('Punkt innen / außen / auf dem Rand (Rand ist inkl.)', () => {
    const r = { minX: 0, minZ: 0, maxX: 2, maxZ: 2 };
    expect(pointInRect({ x: 1, z: 1 }, r)).toBe(true);
    expect(pointInRect({ x: 2, z: 2 }, r)).toBe(true);
    expect(pointInRect({ x: 2.5, z: 1 }, r)).toBe(false);
    expect(pointInRect({ x: -0.1, z: 1 }, r)).toBe(false);
    expect(pointInRect({ x: 1, z: 3 }, r)).toBe(false);
  });
});

describe('segmentIntersectsRect', () => {
  const r = { minX: 0, minZ: 0, maxX: 2, maxZ: 2 };

  it('Segment durch das rect -> true', () => {
    expect(segmentIntersectsRect({ x: -1, z: 1 }, { x: 3, z: 1 }, r)).toBe(true);
  });

  it('Segment daneben -> false', () => {
    expect(segmentIntersectsRect({ x: -1, z: 3 }, { x: 3, z: 3 }, r)).toBe(false);
    expect(segmentIntersectsRect({ x: 0, z: 2.5 }, { x: 2, z: 2.5 }, r)).toBe(false);
  });

  it('Endpunkt innen -> true', () => {
    expect(segmentIntersectsRect({ x: 5, z: 5 }, { x: 1, z: 1 }, r)).toBe(true);
    expect(segmentIntersectsRect({ x: 0.5, z: 0.5 }, { x: 1.5, z: 1.5 }, r)).toBe(true);
  });
});

describe('idsInRect', () => {
  it('liefert genau die Entities, die das rect berühren', () => {
    const plan: Plan = {
      walls: [
        { id: 'w-in', a: { x: -1, z: 1 }, b: { x: 3, z: 1 } }, // Segment schneidet rect
        { id: 'w-out', a: { x: 5, z: 5 }, b: { x: 6, z: 6 } },
      ],
      doors: [
        { id: 'd-in', x: 1, z: 1, rot: 0, width: 1, swing: 1, hinge: 'start' }, // center im rect
        { id: 'd-out', x: 9, z: 9, rot: 0, width: 1, swing: 1, hinge: 'start' },
      ],
      dimensions: [
        { id: 'dim-in', from: { x: 0.5, z: 0.5 }, to: { x: 5, z: 5 }, offset: 0.3, label: 'x' }, // from im rect
        { id: 'dim-out', from: { x: 8, z: 8 }, to: { x: 9, z: 9 }, offset: 0.3, label: 'y' },
      ],
      furniture: [
        mkFurniture('f-in', 1, 1, 1, 1), // center im rect
        mkFurniture('f-corner', 2.5, 1, 1, 1), // center draußen, Ecke (2, 0.5) im rect
        mkFurniture('f-out', 10, 10, 1, 1),
      ],
    };
    const ids = idsInRect(plan, { minX: 0, minZ: 0, maxX: 2, maxZ: 2 });
    expect(new Set(ids)).toEqual(new Set(['f-in', 'f-corner', 'w-in', 'd-in', 'dim-in']));
  });
});

describe('resizeFromCorner', () => {
  it('Eck-Handle ohne Rotation: gegenüberliegendes Eck bleibt fix, w/d folgen dem Zeiger', () => {
    // furniture center (2,3), w=2, d=1 -> corner 2 at (3,3.5), anchor corner 0 at (1,2.5)
    const f = mkFurniture('f', 2, 3, 2, 1, 0);
    const r = resizeFromCorner(f, 2, { x: 5, z: 5 }, { proportional: false, grid: null, min: 0.05 });
    expect(r.w).toBeCloseTo(4, PREC);
    expect(r.d).toBeCloseTo(2.5, PREC);
    // anchor (1,2.5) stays put: new center = anchor + (w/2, d/2)
    expectVec({ x: r.x, z: r.z }, 3, 3.75);
  });
  it('rotierte Möbel: Skalierung erfolgt in lokalen Achsen, Anker bleibt world-fix', () => {
    // Ecken wie im Renderer (Naht in orientation.ts): world = center + (lx·c - lz·s, lx·s + lz·c).
    // rot 90°: lokale +X-Achse zeigt in world +Z. furniture center (0,0), w=2, d=1.
    // corner 2 (lokal (1,0.5)) liegt world bei (-0.5,1), Anker corner 0 world bei (0.5,-1).
    const f = mkFurniture('f', 0, 0, 2, 1, Math.PI / 2);
    // Zeiger auf (-0.5,3.6): bewegt sich entlang world +z = lokale +X
    const r = resizeFromCorner(f, 2, { x: -0.5, z: 3.6 }, { proportional: false, grid: null, min: 0.05 });
    expect(r.w).toBeCloseTo(4.6, PREC); // Zeiger bewegt sich entlang lokaler X
    expect(r.d).toBeCloseTo(1, PREC); // lokale Tiefe unverändert
    // Anker world (0.5,-1) bleibt fix; gezogene Ecke landet exakt auf dem Zeiger:
    // Mitte = Anker + (w/2 in lokaler +X-Richtung=(0,1), d/2 in lokaler +Z=(−1,0))
    // = (0.5,-1) + (0,2.3) + (-0.5,0) = (0,1.3)
    expectVec({ x: r.x, z: r.z }, 0, 1.3);
  });

  it('Minimum 5 cm: nah am Anker gezogen schrumpft nicht unter min', () => {
    const f = mkFurniture('f', 0, 0, 2, 2, 0);
    const r = resizeFromCorner(f, 2, { x: -0.9, z: -0.9 }, { proportional: false, grid: null, min: 0.05 });
    expect(r.w).toBeGreaterThanOrEqual(0.05);
    expect(r.d).toBeGreaterThanOrEqual(0.05);
  });

  it('Grid-Snap: Abmessungen werden auf das Raster gerundet', () => {
    const f = mkFurniture('f', 0, 0, 2, 1, 0);
    // Zeiger bei (3.237, 2.87) relativ zu Anker (-1,-0.5): raw w=4.237 -> 4.2, d=3.37 -> 3.4
    const r = resizeFromCorner(f, 2, { x: 3.237, z: 2.87 }, { proportional: false, grid: 0.1, min: 0.05 });
    expect(r.w).toBeCloseTo(4.2, 6);
    expect(r.d).toBeCloseTo(3.4, 6);
  });

  it('Shift proportional: Seitenverhältnis bleibt erhalten (dominante Achse führt)', () => {
    const f = mkFurniture('f', 0, 0, 2, 1, 0);
    // raw: w=4 (k=2), d=1.5 (k=1.5) -> proportional folgt der dominanten Achse: k=2
    const r = resizeFromCorner(f, 2, { x: 3, z: 1.5 }, { proportional: true, grid: null, min: 0.05 });
    expect(r.w).toBeCloseTo(4, PREC);
    expect(r.d).toBeCloseTo(2, PREC);
  });

  it('Shift + Grid-Snap kombiniert: Proportionalität bleibt exakt, dominante Achse rastet ein', () => {
    const f = mkFurniture('f', 0, 0, 2, 1, 0);
    // raw w=4.3, d=2.15 (k=2.15 auf beiden Achsen): w rastet auf 4.3,
    // proportional bleibt d exakt k*d0 = 2.15 (nicht einzeln auf 2.1/2.2 gerundet)
    const r = resizeFromCorner(f, 2, { x: 3.3, z: 1.65 }, { proportional: true, grid: 0.1, min: 0.05 });
    expect(r.w).toBeCloseTo(4.3, 6);
    expect(r.d).toBeCloseTo(2.15, 6);
    expect(r.w / r.d).toBeCloseTo(2, 6); // Seitenverhältnis exakt erhalten
  });
});
