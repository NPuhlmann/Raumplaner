import type { Door, Dimension, Furniture, Plan, Vec2, Wall } from './types';

export const PLAN_FILE_EXT = '.raumplan.json';

/** Wrapper-Format der gespeicherten Datei (analog .excalidraw). */
export interface PlanFile {
  type: 'raumplaner';
  version: 1;
  savedAt: string;
  plan: Plan;
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isVec(v: unknown): v is Vec2 {
  return !!v && typeof v === 'object' && isNum((v as Vec2).x) && isNum((v as Vec2).z);
}

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

function num(v: unknown, fallback: number): number {
  return isNum(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return isStr(v) ? v : fallback;
}

function pick<T>(arr: unknown, ok: (v: unknown) => v is T): T[] {
  return Array.isArray(arr) ? arr.filter(ok) : [];
}

function parseWall(w: unknown): w is Wall {
  if (!w || typeof w !== 'object' || !isStr((w as Wall).id)) return false;
  const wall = w as Wall;
  if (!isVec(wall.a) || !isVec(wall.b)) return false;
  if (wall.points !== undefined && !Array.isArray(wall.points)) return false;
  return true;
}

function parseDoor(d: unknown): d is Door {
  if (!d || typeof d !== 'object' || !isStr((d as Door).id)) return false;
  const door = d as Door;
  return isNum(door.x) && isNum(door.z) && isNum(door.rot) && isNum(door.width);
}

function parseDimension(d: unknown): d is Dimension {
  if (!d || typeof d !== 'object' || !isStr((d as Dimension).id)) return false;
  const dim = d as Dimension;
  return isVec(dim.from) && isVec(dim.to);
}

function parseFurniture(f: unknown): f is Furniture {
  if (!f || typeof f !== 'object' || !isStr((f as Furniture).id)) return false;
  const fur = f as Furniture;
  return isNum(fur.x) && isNum(fur.z) && isNum(fur.rot) && isNum(fur.w) && isNum(fur.d) && isNum(fur.h);
}

/**
 * Parst den Inhalt einer Plan-Datei. Akzeptiert sowohl das Wrapper-Format
 * ({ type: 'raumplaner', plan: {...} }) als auch nacktes Plan-JSON (wie vom
 * Server unter /api/plans/{name} geliefert). Wirft Error mit deutscher
 * Fehlermeldung bei ungültigen Dateien.
 */
export function parsePlanFile(text: string): Plan {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Keine gültige JSON-Datei');
  }
  const raw = (data && typeof data === 'object' && !Array.isArray(data) && 'plan' in data ? (data as PlanFile).plan : data) as Partial<Plan> | null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Datei enthält keinen Plan');

  const hasAnyKey = ['walls', 'doors', 'dimensions', 'furniture'].some((k) => Array.isArray((raw as Record<string, unknown>)[k]));
  if (!hasAnyKey) throw new Error('Datei enthält keine Plan-Daten (walls/doors/dimensions/furniture fehlen)');

  const walls = pick<Wall>(raw.walls, parseWall).map((w) => ({
    ...w,
    points: Array.isArray(w.points) ? w.points.filter(isVec) : undefined,
    label: isStr(w.label) ? w.label : undefined,
  }));
  const doors = pick<Door>(raw.doors, parseDoor).map((d): Door => ({
    ...d,
    swing: d.swing === -1 ? -1 : 1,
    hinge: d.hinge === 'end' ? 'end' : 'start',
  }));
  const dimensions = pick<Dimension>(raw.dimensions, parseDimension).map((d): Dimension => ({
    ...d,
    offset: num(d.offset, 0),
    label: str(d.label, ''),
  }));
  const furniture = pick<Furniture>(raw.furniture, parseFurniture).map((f): Furniture => ({
    ...f,
    kind: str(f.kind, 'custom') as Furniture['kind'],
    rot: num(f.rot, 0),
    label: str(f.label, ''),
    outline: Array.isArray(f.outline) ? f.outline.filter(isVec) : undefined,
  }));
  return { walls, doors, dimensions, furniture };
}

export function serializePlan(plan: Plan): string {
  const file: PlanFile = {
    type: 'raumplaner',
    version: 1,
    savedAt: new Date().toISOString(),
    plan,
  };
  return JSON.stringify(file, null, 2);
}

export function sanitizeBaseName(name: string): string {
  const base = name.replace(/\.raumplan\.json$/i, '').replace(/\.json$/i, '').replace(/[^\w\-.]/g, '_');
  return base || 'raumplan';
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadPlanFile(plan: Plan, baseName: string): void {
  const blob = new Blob([serializePlan(plan)], { type: 'application/json' });
  downloadBlob(blob, `${sanitizeBaseName(baseName)}${PLAN_FILE_EXT}`);
}

// --- 2D-Grundriss als SVG (Vogelperspektive, zum Teilen/Drucken) ---

const SVG_W = 1200;
const SVG_H = 900;
const SVG_PAD = 60;

/** Welt-Koordinate (x,z) -> SVG-Koordinate. 1 m = s px, z-Achse nach unten. */
interface SvgMap {
  (x: number, z: number): { x: number; y: number };
  s: number;
}

function svgMap(plan: Plan): SvgMap {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const visit = (x: number, z: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  };
  for (const w of plan.walls) {
    visit(w.a.x, w.a.z);
    visit(w.b.x, w.b.z);
    w.points?.forEach((p) => visit(p.x, p.z));
  }
  for (const d of plan.doors) {
    const dx = Math.cos(d.rot) * d.width / 2;
    const dz = Math.sin(d.rot) * d.width / 2;
    visit(d.x - dx, d.z - dz);
    visit(d.x + dx, d.z + dz);
  }
  for (const dim of plan.dimensions) {
    visit(dim.from.x, dim.from.z);
    visit(dim.to.x, dim.to.z);
  }
  for (const f of plan.furniture) {
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    const pts = f.outline ?? [
      { x: -f.w / 2, z: -f.d / 2 }, { x: f.w / 2, z: -f.d / 2 },
      { x: f.w / 2, z: f.d / 2 }, { x: -f.w / 2, z: f.d / 2 },
    ];
    for (const p of pts) visit(f.x + p.x * c + p.z * s, f.z - p.x * s + p.z * c);
  }
  if (!Number.isFinite(minX)) { minX = 0; minZ = 0; maxX = 10; maxZ = 10; }
  const bw = Math.max(maxX - minX, 0.001);
  const bh = Math.max(maxZ - minZ, 0.001);
  const s = Math.min((SVG_W - 2 * SVG_PAD) / bw, (SVG_H - 2 * SVG_PAD) / bh);
  const map = (x: number, z: number) => ({ x: (x - minX) * s + SVG_PAD, y: (z - minZ) * s + SVG_PAD });
  map.s = s;
  return map;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Rendert den Plan als 2D-Grundriss-SVG (Draufsicht, 1 m = s px). */
export function planToSvg(plan: Plan): string {
  const m = svgMap(plan);
  const s = m.s;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${SVG_H}" viewBox="0 0 ${SVG_W} ${SVG_H}" font-family="sans-serif">`);
  parts.push(`<rect width="${SVG_W}" height="${SVG_H}" fill="#ffffff"/>`);

  // Möbel zuerst (liegen unter Wänden/Türen im Symbolbild)
  for (const f of plan.furniture) {
    const c = Math.cos(f.rot), sn = Math.sin(f.rot);
    const pts = f.outline ?? [
      { x: -f.w / 2, z: -f.d / 2 }, { x: f.w / 2, z: -f.d / 2 },
      { x: f.w / 2, z: f.d / 2 }, { x: -f.w / 2, z: f.d / 2 },
    ];
    const svgPts = pts.map((p) => {
      const w = m(f.x + p.x * c + p.z * sn, f.z - p.x * sn + p.z * c);
      return `${w.x.toFixed(1)},${w.y.toFixed(1)}`;
    }).join(' ');
    parts.push(`<polygon points="${svgPts}" fill="#e8eef7" stroke="#335" stroke-width="${Math.max(1.5, 0.03 * s)}"/>`);
    const ctr = m(f.x, f.z);
    const label = f.label || `${f.w.toFixed(2)}×${f.d.toFixed(2)}×${f.h.toFixed(2)} m`;
    parts.push(`<text x="${ctr.x.toFixed(1)}" y="${ctr.y.toFixed(1)}" font-size="${Math.max(12, 0.25 * s)}" text-anchor="middle" dominant-baseline="middle" fill="#223">${esc(label)}</text>`);
  }

  // Maßlinien
  for (const d of plan.dimensions) {
    const a = m(d.from.x, d.from.z);
    const b = m(d.to.x, d.to.z);
    parts.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#c06" stroke-width="1.5"/>`);
    const label = d.label || `${Math.hypot(d.to.x - d.from.x, d.to.z - d.from.z).toFixed(2)} m`;
    parts.push(`<text x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - 6).toFixed(1)}" font-size="${Math.max(12, 0.22 * s)}" text-anchor="middle" fill="#c06">${esc(label)}</text>`);
  }

  // Wände
  for (const w of plan.walls) {
    const pts = [w.a, ...(w.points ?? []), w.b].map((p) => {
      const q = m(p.x, p.z);
      return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    }).join(' ');
    parts.push(`<polyline points="${pts}" fill="none" stroke="#111" stroke-width="${Math.max(2, 0.12 * s)}" stroke-linejoin="round" stroke-linecap="round"/>`);
    if (w.label) {
      const mid = w.points?.length ? w.points[Math.floor(w.points.length / 2)] : { x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 };
      const p = m(mid.x, mid.z);
      parts.push(`<text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" font-size="${Math.max(11, 0.2 * s)}" text-anchor="middle" fill="#111">${esc(w.label)}</text>`);
    }
  }

  // Türen: Segment + Schwenkbogen
  for (const d of plan.doors) {
    const dx = Math.cos(d.rot) * d.width / 2;
    const dz = Math.sin(d.rot) * d.width / 2;
    const start = { x: d.x - dx, z: d.z - dz };
    const end = { x: d.x + dx, z: d.z + dz };
    const hinge = d.hinge === 'end' ? end : start;
    const open = d.hinge === 'end' ? start : end;
    const leafRot = d.rot + (d.swing * Math.PI) / 2;
    const leafTip = { x: hinge.x + Math.cos(leafRot) * d.width, z: hinge.z + Math.sin(leafRot) * d.width };
    const a = m(hinge.x, hinge.z);
    const b = m(open.x, open.z);
    const t = m(leafTip.x, leafTip.z);
    parts.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#7a4" stroke-width="${Math.max(2, 0.06 * s)}"/>`);
    parts.push(`<path d="M ${b.x.toFixed(1)} ${b.y.toFixed(1)} A ${(d.width * s).toFixed(1)} ${(d.width * s).toFixed(1)} 0 0 ${d.swing > 0 ? 1 : 0} ${t.x.toFixed(1)} ${t.y.toFixed(1)}" fill="none" stroke="#7a4" stroke-width="1.2" stroke-dasharray="4 3"/>`);
    parts.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${t.x.toFixed(1)}" y2="${t.y.toFixed(1)}" stroke="#7a4" stroke-width="1.2"/>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}

export function downloadPlanSvg(plan: Plan, baseName: string): void {
  const blob = new Blob([planToSvg(plan)], { type: 'image/svg+xml' });
  downloadBlob(blob, `${sanitizeBaseName(baseName)}.grundriss.svg`);
}
