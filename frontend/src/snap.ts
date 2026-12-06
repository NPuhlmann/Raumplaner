import type { Vec2, Wall } from './types';

/**
 * Snap-Policy als EINE Quelle (Issue #14).
 *
 * Alle Operationen sind PUR: Die Konfiguration (Raster an/aus, Schrittweite)
 * wird von außen übergeben — gelesen wird sie aus dem Store ausschließlich in
 * den Aufrufern (scene/drag.ts, ui/InteractionPlane, Vorschauen). Raster-
 * änderungen (z.B. variabler Schritt) passieren an genau einem Ort.
 */

/** Was beim Snappen zu beachten ist; von außen (Store) befüllt. */
export interface SnapPolicy {
  /** Raster-Snap aktiviert? false = Punktdurchstiche, unveränderte Deltas */
  enabled: boolean;
  /** Rasterschritt in Metern */
  grid: number;
}

/** Absolute Position auf das Raster legen (Einzel-Punkt: Wand-Zeichnung, Platzieren, Maß, eigene Form). */
export function snapPoint(p: Vec2, policy: SnapPolicy): Vec2 {
  if (!policy.enabled) return p;
  const g = policy.grid;
  return { x: Math.round(p.x / g) * g, z: Math.round(p.z / g) * g };
}

/**
 * Verschiebungs-Delta auf das Raster quantisieren (Mehrfachauswahl-Verschiebung).
 * Bewusst ein EIGENES snappedes Delta statt `snapPoint(Start+Delta) - Start`:
 * die Startlage der Auswahl muss nicht selbst auf dem Raster liegen.
 */
export function snapDelta(delta: Vec2, policy: SnapPolicy): Vec2 {
  if (!policy.enabled) return delta;
  const g = policy.grid;
  return { x: Math.round(delta.x / g) * g, z: Math.round(delta.z / g) * g };
}

/** Endpunkte von Wänden für das Andock-Snap (nur a/b; Knick-Punkte docken nicht). */
export function wallEnds(walls: Wall[], excludeId?: string): Vec2[] {
  const ends: Vec2[] = [];
  for (const w of walls) {
    if (w.id === excludeId) continue;
    ends.push(w.a, w.b);
  }
  return ends;
}

/** Standard-Andock-Radius in Metern (25 cm). */
export const DOCK_RADIUS = 0.25;

/**
 * Punkt an den nächsten Wand-Endpunkt andocken, wenn er innerhalb des
 * Radius liegt (Wand-Zeichnung, Endpunkt-Drag, Tür-Segment). `excludeId`
 * blendet die eigene Wand aus, damit ein Endpunkt nicht zu sich selbst
 * zurücksnappt.
 */
export function dockEndpoint(p: Vec2, ends: Vec2[], radius = DOCK_RADIUS): Vec2 {
  let best: Vec2 | null = null;
  let bestDist = radius;
  for (const end of ends) {
    const d = Math.hypot(end.x - p.x, end.z - p.z);
    if (d < bestDist) {
      bestDist = d;
      best = end;
    }
  }
  return best ?? p;
}

/** Snap-Policy aus dem Store-Zustand ableiten (einziger Store-Lesepunkt der Policy). */
export function policyFrom(state: { snapEnabled: boolean; gridSize: number }): SnapPolicy {
  return { enabled: state.snapEnabled, grid: state.gridSize };
}