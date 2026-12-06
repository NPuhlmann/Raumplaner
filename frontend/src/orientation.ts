import type { Vec2 } from './types';

/**
 * Die EINE Naht zwischen Plan-Rotation und Mesh-Rotation (Issue #13).
 *
 * Plan-Rotation (rechtshändig im XZ-Plan, siehe `rotateAround`/`obbCorners`
 * in geometry.ts und Glossar "Pivot"): positive Winkel drehen von +X nach +Z.
 * Three.js dreht um die +Y-Achse so, dass +X gegen -Z wandert — das Vorzeichen
 * ist UMGEKEHRT zum Plan. Jede Y-Rotation eines Mesh/Group in der 3D-Ansicht
 * entsteht hier, damit die Konvention genau einen Ort hat (Wand-Segment,
 * Türblatt, Gegenstand, Vorschauen, Eck-Griffe).
 *
 * Umrechnungstafel (rot = Plan-Rotation, lx/lz = lokale Achsen):
 *   world  = center + ( lx·cos(rot) - lz·sin(rot),  lx·sin(rot) + lz·cos(rot) )
 *   meshY  = -rot
 * localToWorld/worldToLocal sind damit die exakten Umkehrungen von
 * rotateAround aus geometry.ts (Plan-Mathe).
 */

/** Plan-Rotation (Radiant, rechtshändig im XZ-Plan) -> Y-Rotation eines Three.js-Mesh/Groups. */
export const planRotToMeshY = (planRot: number): number => -planRot;

/** Plan-Richtung der Strecke a -> b im XZ-Plan (Radiant, atan2 in Plan-Koordinaten). */
export const directionRot = (a: Vec2, b: Vec2): number => Math.atan2(b.z - a.z, b.x - a.x);

/** Y-Rotation eines Box-Mesh, das von a nach b spannt (Wand-Segment, Türblatt-Vorschau). */
export const segmentMeshRotY = (a: Vec2, b: Vec2): number => planRotToMeshY(directionRot(a, b));

/** Plan-lokal -> Welt für eine um `rot` gedrehte Größe (Möbel-Korpus, Eck-Griffe), zentriert um `center`. */
export const localToWorld = (lx: number, lz: number, rot: number, center: Vec2): Vec2 => {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { x: center.x + lx * c - lz * s, z: center.z + lx * s + lz * c };
};

/** Welt -> Plan-lokal (exakte Umkehrung von `localToWorld`), z.B. Zeigerposition im Möbel-System. */
export const worldToLocal = (px: number, pz: number, rot: number, center: Vec2): { lx: number; lz: number } => {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const dx = px - center.x;
  const dz = pz - center.z;
  return { lx: dx * c + dz * s, lz: -dx * s + dz * c };
};