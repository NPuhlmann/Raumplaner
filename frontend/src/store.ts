import { create } from 'zustand';
import type { Dimension, Door, Furniture, Plan, Tool, Vec2, Wall } from './types';

const SNAP_ENDPOINT_DIST = 0.25;

/** Snap a wall endpoint to the endpoint of an existing wall (andock). */
export function snapEndpoint(p: Vec2, excludeId?: string): Vec2 {
  const { walls } = useStore.getState();
  let best: Vec2 | null = null;
  let bestDist = SNAP_ENDPOINT_DIST;
  for (const w of walls) {
    if (w.id === excludeId) continue;
    for (const end of [w.a, w.b]) {
      const d = Math.hypot(end.x - p.x, end.z - p.z);
      if (d < bestDist) {
        bestDist = d;
        best = end;
      }
    }
  }
  return best ?? p;
}

/** Patch accepted by update(): partial fields of any entity type. */
export type EntityPatch = Partial<Wall> & Partial<Door> & Partial<Dimension> & Partial<Furniture>;

let counter = 0;
export const uid = () => `id-${Date.now().toString(36)}-${(counter++).toString(36)}`;

export const snap = (v: number, grid: number) => Math.round(v / grid) * grid;
export const dist = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);

interface State extends Plan {
  tool: Tool;
  viewMode: 'top' | 'free';
  setViewMode: (v: 'top' | 'free') => void;
  customPoints: Vec2[];
  addCustomPoint: (p: Vec2) => void;
  commitCustom: () => void;
  cancelCustom: () => void;
  snapEnabled: boolean;
  gridSize: number;
  /** toggle 3D labels (furniture, dimensions, doors, wall lengths) */
  showLabels: boolean;
  setShowLabels: (v: boolean) => void;
  /** true while a wall/door drag is active (enables the capture bridge) */
  dragActive: boolean;
  setDragActive: (v: boolean) => void;
  selectedId: string | null;
  /** temporary in-progress wall while drawing */
  pendingWall: { a: Vec2; b: Vec2 } | null;
  /** in-progress door segment (two clicks) */
  pendingDoor: { a: Vec2; b: Vec2 } | null;
  /** first clicked point of a dimension line */
  pendingDim: Vec2 | null;
  hoverPoint: Vec2 | null;

  setTool: (t: Tool) => void;
  setSnap: (v: boolean) => void;
  setSelected: (id: string | null) => void;
  setHoverPoint: (p: Vec2 | null) => void;
  setPendingWall: (w: { a: Vec2; b: Vec2 } | null) => void;
  setPendingDoor: (d: { a: Vec2; b: Vec2 } | null) => void;
  setPendingDim: (p: Vec2 | null) => void;

  addWall: (a: Vec2, b: Vec2) => void;
  addDoor: (a: Vec2, b: Vec2) => void;
  addDimension: (from: Vec2, to: Vec2, offset: number, label: string) => void;
  addFurniture: (f: Omit<Furniture, 'id'>) => string;
  update: (id: string, patch: EntityPatch) => void;
  remove: (id: string) => void;

  loadPlan: (p: Plan) => void;
  getPlan: () => Plan;
  clearAll: () => void;
}

const FURNITURE_DEFAULTS: Record<Exclude<Furniture['kind'], 'custom'>, { w: number; d: number; h: number; label: string }> = {
  stehlampe: { w: 0.4, d: 0.4, h: 1.6, label: 'Stehlampe' },
  sofa: { w: 2.0, d: 0.9, h: 0.85, label: 'Sofa' },
  tisch: { w: 1.6, d: 0.9, h: 0.75, label: 'Tisch' },
  stuhl: { w: 0.45, d: 0.5, h: 0.9, label: 'Stuhl' },
  sessel: { w: 0.8, d: 0.85, h: 0.9, label: 'Sessel' },
  bett: { w: 1.6, d: 2.0, h: 0.55, label: 'Bett' },
  schrank: { w: 1.2, d: 0.6, h: 2.1, label: 'Schrank' },
};

export const furnitureDefaults = (kind: Furniture['kind']) =>
  kind === 'custom' ? { w: 1, d: 1, h: 1, label: 'Gegenstand' } : FURNITURE_DEFAULTS[kind];

type LegacyDoor = Door & { wallId?: string; t?: number; kind?: string };

/** Convert legacy wall-bound doors (wallId + t) to free segments. */
function migrateDoors(doors: Door[], walls: Wall[]): Door[] {
  return doors.map((d) => {
    const legacy = d as LegacyDoor;
    if (legacy.wallId === undefined || legacy.t === undefined) return d;
    const wall = walls.find((w) => w.id === legacy.wallId);
    if (!wall) return { ...legacy, wallId: undefined, t: undefined, kind: undefined };
    const len = dist(wall.a, wall.b);
    if (len === 0) return d;
    const ux = (wall.b.x - wall.a.x) / len;
    const uz = (wall.b.z - wall.a.z) / len;
    const t = Math.max(0, Math.min(len, legacy.t!));
    return {
      ...legacy,
      wallId: undefined,
      t: undefined,
      kind: undefined,
      x: wall.a.x + ux * t,
      z: wall.a.z + uz * t,
      rot: Math.atan2(uz, ux),
    } as Door;
  });
}

export const useStore = create<State>((set, get) => ({
  walls: [],
  doors: [],
  dimensions: [],
  furniture: [],
  tool: 'wall',
  viewMode: 'top',
  customPoints: [],
  setViewMode: (v) => set({ viewMode: v }),
  addCustomPoint: (p) => set((s) => ({ customPoints: [...s.customPoints, p] })),
  commitCustom: () => {
    const pts = get().customPoints;
    set({ customPoints: [] });
    if (pts.length < 3) return;
    const xs = pts.map((p) => p.x);
    const zs = pts.map((p) => p.z);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    get().addFurniture({
      kind: 'custom',
      x: cx, z: cz, rot: 0,
      w: Math.max(0.1, Math.max(...xs) - Math.min(...xs)),
      d: Math.max(0.1, Math.max(...zs) - Math.min(...zs)),
      h: 0.8,
      label: 'Eigene Form',
      outline: pts.map((p) => ({ x: p.x - cx, z: p.z - cz })),
    });
  },
  cancelCustom: () => set({ customPoints: [] }),
  snapEnabled: true,
  gridSize: 0.1,
  showLabels: true,
  setShowLabels: (v) => set({ showLabels: v }),
  dragActive: false,
  setDragActive: (v) => set({ dragActive: v }),
  selectedId: null,
  pendingWall: null,
  pendingDoor: null,
  pendingDim: null,
  hoverPoint: null,

  setTool: (t) => set({ tool: t, pendingWall: null, pendingDoor: null, pendingDim: null, customPoints: [], selectedId: null, dragActive: false }),
  setSnap: (v) => set({ snapEnabled: v }),
  setSelected: (id) => set({ selectedId: id }),
  setHoverPoint: (p) => set({ hoverPoint: p }),
  setPendingWall: (w) => set({ pendingWall: w }),
  setPendingDoor: (d) => set({ pendingDoor: d }),
  setPendingDim: (p) => set({ pendingDim: p }),

  addWall: (a, b) =>
    set((s) => ({ walls: [...s.walls, { id: uid(), a, b }], pendingWall: null })),

  addDoor: (a, b) => {
    const width = dist(a, b);
    const rot = Math.atan2(b.z - a.z, b.x - a.x);
    set((s) => ({
      doors: [
        ...s.doors,
        { id: uid(), x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot, width, swing: 1 as const, hinge: 'start' as const },
      ],
      pendingDoor: null,
    }));
  },

  addDimension: (from, to, offset, label) =>
    set((s) => ({ dimensions: [...s.dimensions, { id: uid(), from, to, offset, label }] })),

  addFurniture: (f) => {
    const id = uid();
    set((s) => ({ furniture: [...s.furniture, { ...f, id }], selectedId: id, tool: 'select' }));
    return id;
  },

  update: (id, patch) =>
    set((s) => ({
      walls: s.walls.map((x) => (x.id === id ? { ...x, ...patch } : x)),
      doors: s.doors.map((x) => (x.id === id ? { ...x, ...patch } : x)),
      dimensions: s.dimensions.map((x) => (x.id === id ? { ...x, ...patch } : x)),
      furniture: s.furniture.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    })),

  remove: (id) =>
    set((s) => ({
      walls: s.walls.filter((x) => x.id !== id),
      doors: s.doors.filter((x) => x.id !== id),
      dimensions: s.dimensions.filter((x) => x.id !== id),
      furniture: s.furniture.filter((x) => x.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    })),

  loadPlan: (p) => set({ ...p, doors: migrateDoors(p.doors, p.walls), selectedId: null, pendingWall: null, pendingDoor: null, pendingDim: null }),
  getPlan: () => {
    const { walls, doors, dimensions, furniture } = get();
    return { walls, doors, dimensions, furniture };
  },
  clearAll: () => set({ walls: [], doors: [], dimensions: [], furniture: [], selectedId: null }),
}));