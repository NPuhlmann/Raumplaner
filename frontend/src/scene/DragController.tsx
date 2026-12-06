import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { getOrbitControls } from './orbitControls';
import { useStore } from '../store';
import { activeDrag, endDrag, moveDrag } from './drag';

/**
 * Pointer-Lifecycle-Bündel (Issue #17): Event-Brücke (Capture-Plane),
 * Safety-Net und Kamerasteuerung-Zustandssicherung an einem Ort. Diese
 * Ebene ist die einzige Stelle, an der Zeiger-Events in die Drag-Logik
 * (drag.ts -> dragStep.ts) übersetzt werden — Aufrufer starten nur noch
 * einen Drag über beginDrag und kennen weder die Brücke noch
 * Unterdrückungs-Flags.
 *
 * Die Capture-Plane (unsichtbar, y=0.05 über dem Boden) ist DAUERHAFT
 * gemountet. Würde sie erst bei dragActive via React gemountet, verlören
 * Pointer-Moves und Releases, die vor dem React-Commit eintreffen
 * (schnische Drags), ihre Wirkung: der Drag endete dann mit veraltetem
 * Anker statt aktueller Zeigerposition — das Rubber-Band wertet ein
 * Mini-Rect als Klick ins Leere aus und leert die Auswahl. Die Handler
 * prüfen deshalb selbst, ob überhaupt ein Drag läuft, und stoppropagieren
 * nur dann — im Leerlauf bleiben alle Events ungehindert durch.
 */
export function DragBridge() {
  const active = useStore((s) => s.dragActive);
  const hit = useRef(new THREE.Vector3());
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));

  useEffect(() => {
    if (!active) return;
    // Kamerasteuerung: synchron gesperrt schon beim Drag-Start (drag.ts
    // begin(), sonst dreht ein Frame dazwischen die Kamera). Der Effect
    // hält den Zustand über die ganze Session und schließt am Ende wieder
    // auf — auch wenn die Scene mitten im Drag demontiert wird.
    const controls = getOrbitControls();
    if (controls) controls.enabled = false;
    // Safety-Net: ein pointerup/pointercancel, der den Canvas nie erreicht
    // (losgelassen außerhalb des Fensters, OS-Geste etc.), darf den Drag
    // nicht am Cursor festkleben lassen. Die Session wird beim Event
    // selbst eingefangen und im Timeout nur noch geschlossen, wenn genau
    // diese Session unverändert läuft: Kommt der Canvas-Release hinterher,
    // ist der Drag über die Brücke schon beendet (No-op); ein inzwischen
    // gestarteter NEUER Drag wird nicht mehr abgeschlossen.
    const onUp = () => {
      const session = activeDrag();
      if (session === null) return;
      setTimeout(() => endDrag(session), 0);
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const c = getOrbitControls();
      if (c) c.enabled = true;
    };
  }, [active]);

  return (
    <mesh
      position={[0, 0.05, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (!activeDrag()) return; // Leerlauf: Events ungehindert durchreichen
        e.stopPropagation();
        if (!e.ray.intersectPlane(plane.current, hit.current)) return;
        moveDrag(hit.current.x, hit.current.z);
      }}
      onPointerUp={(e: ThreeEvent<PointerEvent>) => {
        if (!activeDrag()) return;
        e.stopPropagation();
        endDrag();
      }}
    >
      <planeGeometry args={[400, 400]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  );
}