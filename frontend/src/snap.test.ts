import { describe, expect, it } from 'vitest';
import { DOCK_RADIUS, dockEndpoint, policyFrom, snapDelta, snapPoint, wallEnds } from './snap';
import type { SnapPolicy } from './snap';
import type { Vec2, Wall } from './types';

const on = (grid = 0.1): SnapPolicy => ({ enabled: true, grid });
const off: SnapPolicy = { enabled: false, grid: 0.1 };

describe('snapPoint', () => {
  it('Raster 0,1 m: Punkt wird auf Zehntel-Zellen gerundet', () => {
    const r = snapPoint({ x: 1.237, z: 2.871 }, on(0.1));
    expect(r.x).toBeCloseTo(1.2, 9);
    expect(r.z).toBeCloseTo(2.9, 9);
  });

  it('Raster 0,5 m: Punkt wird auf halbe Meter gerundet', () => {
    const r = snapPoint({ x: 1.7, z: 2.3 }, on(0.5));
    expect(r.x).toBeCloseTo(1.5, 9);
    expect(r.z).toBeCloseTo(2.5, 9);
  });

  it('Snap aus: Punkt unverändert', () => {
    expect(snapPoint({ x: 1.237, z: 2.871 }, off)).toEqual({ x: 1.237, z: 2.871 });
  });
});

describe('snapDelta', () => {
  it('Delta wird quantisiert, Startlage bleibt außen vor', () => {
    // Positions-Snap würde 1.07 -> 1.1 runden; Delta-Snap hält das Delta 0.07 -> 0.1
    const a = snapDelta({ x: 0.07, z: 0.13 }, on(0.1));
    expect(a.x).toBeCloseTo(0.1, 9);
    expect(a.z).toBeCloseTo(0.1, 9);
    const b = snapDelta({ x: -0.04, z: 0.06 }, on(0.5));
    expect(Math.abs(b.x)).toBe(0);
    expect(Math.abs(b.z)).toBe(0);
  });

  it('Snap aus: Delta unverändert (unterschiedlich zu Positions-Snap)', () => {
    expect(snapDelta({ x: 0.07, z: 0.13 }, off)).toEqual({ x: 0.07, z: 0.13 });
  });

  it('Delta- und Positions-Snap können voneinander abweichen', () => {
    const p = { x: 1.07, z: 0 };
    // Positions-Snap von 1.07 -> 1.1 (Delta zum Ursprung 0.1);
    // Delta-Snap des Roh-Deltas 0.07 -> 0.1. Beide Policy-Wege sind dokumentiert.
    expect(snapPoint({ x: p.x + 0.03, z: 0 }, on(0.1)).x).toBe(1.1);
    expect(snapDelta({ x: 0.07, z: 0 }, on(0.1)).x).toBe(0.1);
  });
});

describe('wallEnds', () => {
  const walls: Wall[] = [
    { id: 'w1', a: { x: 0, z: 0 }, b: { x: 1, z: 0 }, points: [{ x: 0.5, z: 0.5 }] },
    { id: 'w2', a: { x: 2, z: 2 }, b: { x: 3, z: 2 } },
  ];

  it('liefert a/b aller Wände, ohne Knick-Punkte', () => {
    const ends = wallEnds(walls);
    expect(ends).toHaveLength(4);
    // nur a/b, keine Knick-Punkte
    expect(ends.some((e) => e.x === 0.5 && e.z === 0.5)).toBe(false);
    expect(ends.some((e) => e.x === 0 && e.z === 0)).toBe(true);
    expect(ends.some((e) => e.x === 1 && e.z === 0)).toBe(true);
  });

  it('excludeId blendet die eigene Wand aus', () => {
    const ends = wallEnds(walls, 'w1');
    expect(ends).toHaveLength(2);
    expect(ends.every((e) => e.x >= 2)).toBe(true);
  });
});

describe('dockEndpoint', () => {
  const ends: Vec2[] = [
    { x: 0, z: 0 },
    { x: 2, z: 0 },
  ];

  it('innerhalb des Radius: snappt auf den nächsten Endpunkt', () => {
    expect(dockEndpoint({ x: 0.2, z: 0.1 }, ends)).toEqual({ x: 0, z: 0 });
    expect(dockEndpoint({ x: 1.9, z: -0.1 }, ends)).toEqual({ x: 2, z: 0 });
  });

  it('außerhalb des Radius: unverändert', () => {
    const p = { x: 1, z: 1 };
    expect(dockEndpoint(p, ends)).toBe(p);
  });

  it('Radius-Grenze ist exklusiv (< radius, nicht <=)', () => {
    const p = { x: DOCK_RADIUS, z: 0 };
    expect(dockEndpoint(p, ends)).toBe(p);
  });

  it('leere Endpunkt-Liste: unverändert', () => {
    expect(dockEndpoint({ x: 1, z: 1 }, [])).toEqual({ x: 1, z: 1 });
  });
});

describe('policyFrom', () => {
  it('bildet Store-Felder auf die Policy ab', () => {
    expect(policyFrom({ snapEnabled: true, gridSize: 0.5 })).toEqual({ enabled: true, grid: 0.5 });
    expect(policyFrom({ snapEnabled: false, gridSize: 0.1 })).toEqual({ enabled: false, grid: 0.1 });
  });
});