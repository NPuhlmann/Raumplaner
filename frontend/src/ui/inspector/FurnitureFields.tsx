import { useStore } from '../../store';
import type { Furniture } from '../../types';
import { Field } from './Field';

export function FurnitureFields({ f }: { f: Furniture }) {
  const updateFurniture = useStore((s) => s.updateFurniture);
  return (
    <>
      <Field label="Beschriftung">
        <input value={f.label} onChange={(e) => updateFurniture(f.id, { label: e.target.value })} />
      </Field>
      <div className="field-grid">
        <Field label="Breite (m)">
          <input type="number" min={0.05} step={0.05} value={f.w}
            onChange={(e) => updateFurniture(f.id, { w: Math.max(0.05, Number(e.target.value)) })} />
        </Field>
        <Field label="Tiefe (m)">
          <input type="number" min={0.05} step={0.05} value={f.d}
            onChange={(e) => updateFurniture(f.id, { d: Math.max(0.05, Number(e.target.value)) })} />
        </Field>
        <Field label="Höhe (m)">
          <input type="number" min={0.05} step={0.05} value={f.h}
            onChange={(e) => updateFurniture(f.id, { h: Math.max(0.05, Number(e.target.value)) })} />
        </Field>
        <Field label="Drehung (°)">
          <input type="number" step={15} value={Math.round((f.rot * 180) / Math.PI)}
            onChange={(e) => updateFurniture(f.id, { rot: (Number(e.target.value) * Math.PI) / 180 })} />
        </Field>
        <Field label="Position X (m)">
          <input type="number" step={0.1} value={Number(f.x.toFixed(2))}
            onChange={(e) => updateFurniture(f.id, { x: Number(e.target.value) })} />
        </Field>
        <Field label="Position Z (m)">
          <input type="number" step={0.1} value={Number(f.z.toFixed(2))}
            onChange={(e) => updateFurniture(f.id, { z: Number(e.target.value) })} />
        </Field>
      </div>
    </>
  );
}
