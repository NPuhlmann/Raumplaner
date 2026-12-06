import { describe, expect, it } from 'vitest';
import { directionRot, localToWorld, planRotToMeshY, segmentMeshRotY, worldToLocal } from './orientation';
import { obbCorners, rotateAround } from './geometry';

const DEG = Math.PI / 180;
const TOL = 1e-9;

describe('planRotToMeshY (Issue #13: die eine Naht)', () => {
  it('0° -> 0', () => {
    expect(planRotToMeshY(0)).toBeCloseTo(0, TOL);
  });

  it('90° gegen den Uhrzeigersinn im Plan -> -90° um Y', () => {
    expect(planRotToMeshY(90 * DEG)).toBeCloseTo(-90 * DEG, TOL);
    expect(planRotToMeshY(-90 * DEG)).toBeCloseTo(90 * DEG, TOL);
  });

  it('180° und 270°/negative Winkel', () => {
    expect(planRotToMeshY(180 * DEG)).toBeCloseTo(-180 * DEG, TOL);
    expect(planRotToMeshY(270 * DEG)).toBeCloseTo(-270 * DEG, TOL);
    expect(planRotToMeshY(-90 * DEG)).toBeCloseTo(-planRotToMeshY(90 * DEG), TOL);
  });
});

describe('directionRot + segmentMeshRotY', () => {
  it('Strecke entlang +X: Richtung 0', () => {
    expect(directionRot({ x: 0, z: 0 }, { x: 1, z: 0 })).toBeCloseTo(0, TOL);
    expect(segmentMeshRotY({ x: 0, z: 0 }, { x: 1, z: 0 })).toBeCloseTo(0, TOL);
  });

  it('Strecke entlang +Z: Richtung +90° im Plan, Mesh-Y -90°', () => {
    expect(directionRot({ x: 0, z: 0 }, { x: 0, z: 1 })).toBeCloseTo(90 * DEG, TOL);
    expect(segmentMeshRotY({ x: 0, z: 0 }, { x: 0, z: 1 })).toBeCloseTo(-90 * DEG, TOL);
  });

  it('umgekehrte Richtung: Differenz 180° (modulo Vollkreis)', () => {
    const diff = directionRot({ x: 1, z: 1 }, { x: 0, z: 0 }) - directionRot({ x: 0, z: 0 }, { x: 1, z: 1 });
    expect(Math.abs(Math.abs(diff) - 180 * DEG)).toBeLessThan(1e-9);
  });
});

describe('localToWorld / worldToLocal', () => {
  it('worldToLocal ist die exakte Umkehrung von localToWorld', () => {
    for (const rot of [0, 45 * DEG, 90 * DEG, 180 * DEG, -1.23]) {
      const w = localToWorld(0.3, -0.7, rot, { x: 2, z: -1 });
      const back = worldToLocal(w.x, w.z, rot, { x: 2, z: -1 });
      expect(back.lx).toBeCloseTo(0.3, TOL);
      expect(back.lz).toBeCloseTo(-0.7, TOL);
    }
  });

  it('rot=0: lokal == Offset zum Zentrum', () => {
    const w = localToWorld(0.5, 0.25, 0, { x: 10, z: 10 });
    expect(w.x).toBeCloseTo(10.5, TOL);
    expect(w.z).toBeCloseTo(10.25, TOL);
  });

  it('90°: lokale +X-Achse zeigt im Plan auf +Z (rechtshändig)', () => {
    const w = localToWorld(1, 0, 90 * DEG, { x: 0, z: 0 });
    expect(w.x).toBeCloseTo(0, TOL);
    expect(w.z).toBeCloseTo(1, TOL);
  });
});

describe('Konsistenz Naht <-> Plan-Mathe (Vorzeichen-Regression)', () => {
  it('Mesh-Y-Rotation dreht die lokale +X-Achse auf rotateAround(+X, rot)', () => {
    // Ein Möbel mit rot=90° wird visuell mit meshY=-90° gedreht. Die lokale
    // +X-Achse (1,0) muss dort landen, wo die Plan-Rotation rotateAround sie
    // hinlegt — sonst zeigen Eck-Griffe/Korpus in die falsche Richtung.
    const rot = 90 * DEG;
    const meshY = planRotToMeshY(rot);
    const meshRotatedLocalX = localToWorld(Math.cos(meshY), -Math.sin(meshY), 0, { x: 0, z: 0 });
    const planRotated = rotateAround({ x: 1, z: 0 }, rot, { x: 0, z: 0 });
    expect(meshRotatedLocalX.x).toBeCloseTo(planRotated.x, TOL);
    expect(meshRotatedLocalX.z).toBeCloseTo(planRotated.z, TOL);
  });

  it('obbCorners-Ecke (+hw,+hd) ist exakt localToWorld(+hw,+hd)', () => {
    // localToWorld ist die Umkehrung von rotateAround: die Naht darf keine
    // zweite Ecke-Eigenrechnung einführen (Issue #13).
    const f = { id: 'x', kind: 'sofa' as const, x: 1, z: 2, rot: 0.4, w: 2, d: 0.9, h: 0.85, label: '' };
    const corners = obbCorners(f);
    const world = localToWorld(f.w / 2, f.d / 2, f.rot, { x: f.x, z: f.z });
    expect(world.x).toBeCloseTo(corners[2].x, TOL);
    expect(world.z).toBeCloseTo(corners[2].z, TOL);
  });

  it('0/90/180/270° und negative Winkel: Naht ist eine Involution (y -> -y -> y)', () => {
    for (const deg of [0, 90, 180, 270, -45, 135]) {
      expect(planRotToMeshY(planRotToMeshY(deg * DEG))).toBeCloseTo(deg * DEG, TOL);
    }
  });
});