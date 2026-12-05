export type Vec2 = { x: number; z: number };

export interface Wall {
  id: string;
  a: Vec2; // meters
  b: Vec2; // meters
  /** interior vertices ("Knick") between a and b, ordered a -> ...points -> b */
  points?: Vec2[];
  label?: string;
}

/**
 * A door is a free-standing segment between two wall ends (it docks to
 * wall endpoints). It is NOT cut into a wall.
 */
export interface Door {
  id: string;
  /** center of the door segment, meters */
  x: number;
  z: number;
  /** direction of the door line in radians (start -> end) */
  rot: number;
  width: number;
  /** swing side: 1 = clockwise when facing from start to end, -1 = counter-clockwise */
  swing: 1 | -1;
  /** which end carries the hinge */
  hinge: 'start' | 'end';
}

export interface Dimension {
  id: string;
  from: Vec2;
  to: Vec2;
  offset: number;
  label: string;
}

export type FurnitureKind = 'custom' | 'stehlampe' | 'sofa' | 'tisch' | 'stuhl' | 'sessel' | 'bett' | 'schrank';

export interface Furniture {
  id: string;
  kind: FurnitureKind;
  /** center position, meters */
  x: number;
  z: number;
  /** rotation in radians */
  rot: number;
  /** width along local X, meters */
  w: number;
  /** depth along local Z, meters */
  d: number;
  /** height, meters */
  h: number;
  label: string;
  /** freehand outline in local coordinates (meters, centered), used for kind=custom */
  outline?: Vec2[];
}

export type Tool = 'select' | 'wall' | 'door' | 'dimension' | 'furniture' | 'custom';

export interface Plan {
  walls: Wall[];
  doors: Door[];
  dimensions: Dimension[];
  furniture: Furniture[];
}