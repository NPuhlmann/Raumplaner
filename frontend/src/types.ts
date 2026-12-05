export type Vec2 = { x: number; z: number };

export interface Wall {
  id: string;
  a: Vec2; // meters
  b: Vec2; // meters
  label?: string;
}

export type DoorKind = 'wall' | 'outer';

export interface Door {
  id: string;
  kind: DoorKind;
  wallId: string;
  /** distance from wall start (wall kind) or snap point (outer kind), meters */
  t: number;
  width: number;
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