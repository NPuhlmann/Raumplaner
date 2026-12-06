import { create } from 'zustand';
import type { Dimension, Door, Furniture, FurnitureKind, Plan, Tool, Vec2, Wall } from './types';
import { dist } from './geometry';

export { dist } from './geometry';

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

/** Typed patches for the per-entity update helpers (updateWall etc.). */
export type WallPatch = Partial<Wall>;
export type DoorPatch = Partial<Door>;
export type DimensionPatch = Partial<Dimension>;
export type FurniturePatch = Partial<Furniture>;

let counter = 0;
export const uid = () => `id-${Date.now().toString(36)}-${(counter++).toString(36)}`;

export const snap = (v: number, grid: number) => Math.round(v / grid) * grid;

/** Which entity array an id belongs to; gepflegt von allen add/remove/load/clear-Aktionen. */
type EntityKind = 'wall' | 'door' | 'dimension' | 'furniture';
const entityIndex = new Map<string, EntityKind>();

function rebuildEntityIndex(p: Plan) {
  entityIndex.clear();
  for (const w of p.walls) entityIndex.set(w.id, 'wall');
  for (const d of p.doors) entityIndex.set(d.id, 'door');
  for (const dim of p.dimensions) entityIndex.set(dim.id, 'dimension');
  for (const f of p.furniture) entityIndex.set(f.id, 'furniture');
}

/** Patch nur das Array, in dem die id laut Index lebt (O(1) statt 4 Scans). */
function applyPatch(kind: EntityKind, id: string, patch: EntityPatch) {
  useStore.setState((s) => {
    switch (kind) {
      case 'wall':
        return { walls: s.walls.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
      case 'door':
        return { doors: s.doors.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
      case 'dimension':
        return { dimensions: s.dimensions.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
      case 'furniture':
        return { furniture: s.furniture.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
    }
  });
}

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
  /** all currently selected entity ids (multi-selection via rubber band / shift+click) */
  selectedIds: string[];
  /** active rubber-band rectangle in world XZ, null when idle */
  rubberRect: { x0: number; z0: number; x1: number; z1: number } | null;
  setRubberRect: (r: { x0: number; z0: number; x1: number; z1: number } | null) => void;
  /** temporary in-progress wall while drawing */
  pendingWall: { a: Vec2; b: Vec2 } | null;
  /** in-progress door segment (two clicks) */
  pendingDoor: { a: Vec2; b: Vec2 } | null;
  /** first clicked point of a dimension line */
  pendingDim: Vec2 | null;
  hoverPoint: Vec2 | null;
  /** furniture kind armed in the furniture tool: click on the plan drops it there */
  pendingFurnitureKind: FurnitureKind | null;

  setTool: (t: Tool) => void;
  setPendingFurnitureKind: (k: FurnitureKind | null) => void;
  setSnap: (v: boolean) => void;
  /** replace the selection with a single id (null clears) */
  setSelected: (id: string | null) => void;
  /** shift+click: add/remove an id without dropping the rest */
  toggleSelected: (id: string) => void;
  /** replace the selection with a set of ids (rubber band) */
  setSelectedMany: (ids: string[]) => void;
  clearSelection: () => void;
  setHoverPoint: (p: Vec2 | null) => void;
  setPendingWall: (w: { a: Vec2; b: Vec2 } | null) => void;
  setPendingDoor: (d: { a: Vec2; b: Vec2 } | null) => void;
  setPendingDim: (p: Vec2 | null) => void;

  addWall: (a: Vec2, b: Vec2) => void;
  addDoor: (a: Vec2, b: Vec2) => void;
  /** insert a door centered at a point with a given orientation (click-insert into a wall) */
  addDoorAt: (p: Vec2, rot: number, width?: number) => void;
  addDimension: (from: Vec2, to: Vec2, offset: number, label: string) => void;
  addFurniture: (f: Omit<Furniture, 'id'>) => string;
  update: (id: string, patch: EntityPatch) => void;
  updateWall: (id: string, patch: WallPatch) => void;
  updateDoor: (id: string, patch: DoorPatch) => void;
  updateDimension: (id: string, patch: DimensionPatch) => void;
  updateFurniture: (id: string, patch: FurniturePatch) => void;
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
  selectedIds: [],
  rubberRect: null,
  setRubberRect: (r) => set({ rubberRect: r }),
  pendingWall: null,
  pendingDoor: null,
  pendingDim: null,
  hoverPoint: null,
  pendingFurnitureKind: null,
  setPendingFurnitureKind: (k) => set({ pendingFurnitureKind: k }),

  setTool: (t) => set({ tool: t, pendingWall: null, pendingDoor: null, pendingDim: null, customPoints: [], selectedIds: [], dragActive: false, ...(t === 'furniture' ? {} : { pendingFurnitureKind: null }) }),
  setSnap: (v) => set({ snapEnabled: v }),
  setSelected: (id) => set({ selectedIds: id ? [id] : [] }),
  toggleSelected: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id) ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
    })),
  setSelectedMany: (ids) => set({ selectedIds: ids }),
  clearSelection: () => set({ selectedIds: [] }),
  setHoverPoint: (p) => set({ hoverPoint: p }),
  setPendingWall: (w) => set({ pendingWall: w }),
  setPendingDoor: (d) => set({ pendingDoor: d }),
  setPendingDim: (p) => set({ pendingDim: p }),

  addWall: (a, b) => {
    const id = uid();
    entityIndex.set(id, 'wall');
    set((s) => ({ walls: [...s.walls, { id, a, b }], pendingWall: null }));
  },

  addDoor: (a, b) => {
    const width = dist(a, b);
    const rot = Math.atan2(b.z - a.z, b.x - a.x);
    const id = uid();
    entityIndex.set(id, 'door');
    set((s) => ({
      doors: [
        ...s.doors,
        { id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot, width, swing: 1 as const, hinge: 'start' as const },
      ],
      pendingDoor: null,
    }));
  },

  addDimension: (from, to, offset, label) => {
    const id = uid();
    entityIndex.set(id, 'dimension');
    set((s) => ({ dimensions: [...s.dimensions, { id, from, to, offset, label }] }));
  },

  addDoorAt: (p, rot, width = 0.9) => {
    const id = uid();
    entityIndex.set(id, 'door');
    set((s) => ({
      doors: [
        ...s.doors,
        { id, x: p.x, z: p.z, rot, width: Math.max(0.4, width), swing: 1 as const, hinge: 'start' as const },
      ],
    }));
  },

  addFurniture: (f) => {
    const id = uid();
    entityIndex.set(id, 'furniture');
    set((s) => ({ furniture: [...s.furniture, { ...f, id }], selectedIds: [id], tool: 'select' }));
    return id;
  },

  update: (id, patch) => {
    const kind = entityIndex.get(id);
    if (kind) applyPatch(kind, id, patch);
  },
  updateWall: (id, patch) => applyPatch('wall', id, patch),
  updateDoor: (id, patch) => applyPatch('door', id, patch),
  updateDimension: (id, patch) => applyPatch('dimension', id, patch),
  updateFurniture: (id, patch) => applyPatch('furniture', id, patch),

  remove: (id) => {
    entityIndex.delete(id);
    set((s) => ({
      walls: s.walls.filter((x) => x.id !== id),
      doors: s.doors.filter((x) => x.id !== id),
      dimensions: s.dimensions.filter((x) => x.id !== id),
      furniture: s.furniture.filter((x) => x.id !== id),
      selectedIds: s.selectedIds.filter((x) => x !== id),
    }));
  },

  loadPlan: (p) => {
    rebuildEntityIndex(p);
    set({ ...p, doors: migrateDoors(p.doors, p.walls), selectedIds: [], pendingWall: null, pendingDoor: null, pendingDim: null });
  },
  getPlan: () => {
    const { walls, doors, dimensions, furniture } = get();
    return { walls, doors, dimensions, furniture };
  },
  clearAll: () => {
    entityIndex.clear();
    set({ walls: [], doors: [], dimensions: [], furniture: [], selectedIds: [] });
  },
}));