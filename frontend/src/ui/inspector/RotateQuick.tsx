import { rotateSelection } from '../../scene/drag';
import { Field } from './Field';

/**
 * Quick rotate buttons, Excalidraw-style: turn the selection by a fixed
 * angle around its rotation pivot (the object's own center for a single
 * selection, the centroid of all selected objects for multiple ones).
 */
export function RotateQuick({ ids, label = 'Drehen' }: { ids: string[]; label?: string }) {
  const turn = (deg: number) => rotateSelection(ids, (deg * Math.PI) / 180);
  return (
    <Field label={label}>
      <div className="rotate-quick">
        <button className="tool-btn small" title="90° gegen den Uhrzeigersinn" onClick={() => turn(-90)}>⟲ 90°</button>
        <button className="tool-btn small" title="90° im Uhrzeigersinn" onClick={() => turn(90)}>⟳ 90°</button>
      </div>
    </Field>
  );
}