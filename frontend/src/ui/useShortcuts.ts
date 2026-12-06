import { useEffect } from 'react';
import { useStore } from '../store';

/** Global keyboard shortcuts: ESC cancels, Delete removes the selection. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.key === 'Escape') {
        s.setPendingWall(null);
        s.setPendingDoor(null);
        s.setPendingDim(null);
        s.setPendingFurnitureKind(null);
        s.cancelCustom();
        s.clearSelection();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedIds.length > 0) {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        for (const id of [...s.selectedIds]) s.remove(id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
