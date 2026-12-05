import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { useStore } from '../store';
import { InteractionPlane, PendingCustomOutline, PendingDimension, SceneSetup } from './InteractionPlane';
import { Walls, PendingWall } from './Walls';
import { Doors, PendingDoor, Dimensions, WallLabels } from './DoorsDimensions';
import { FurnitureLayer } from './Furniture';
import { setHtmlPortalTarget } from './htmlPortal';

function ViewSync() {
  const viewMode = useStore((s) => s.viewMode);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as any;

  // DEV-only helpers for headless interaction tests
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as any).__worldToScreen = (x: number, z: number) => {
      const v = new THREE.Vector3(x, 1, z).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((v.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - v.y) / 2) * rect.height,
      };
    };
    (window as any).__cameraPos = () => ({ ...camera.position });
    return () => {
      delete (window as any).__worldToScreen;
      delete (window as any).__cameraPos;
    };
  }, [camera, gl]);
  useEffect(() => {
    if (viewMode === 'top') {
      camera.position.set(0.01, 25, 0.01);
      if (controls) { controls.target.set(0, 0, 0); controls.update(); }
    }
  }, [viewMode, camera, controls]);
  return null;
}

export function Scene() {
  // Stable portal target for drei <Html> labels. Without it, drei falls back
  // to events.connected, which changes during mount/unmount and races with
  // React commits (removeChild errors).
  const portalRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setHtmlPortalTarget(portalRef.current);
    return () => setHtmlPortalTarget(null);
  }, []);
  return (
    <div ref={portalRef} style={{ position: 'absolute', inset: 0 }}>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 45, position: [0.01, 25, 0.01] }} style={{ background: '#e8e4dc' }}>
        <ViewSync />
        <SceneSetup />
        <InteractionPlane />
        <Walls />
        <PendingWall />
        <Doors />
        <PendingDoor />
        <Dimensions />
        <PendingDimension />
        <PendingCustomOutline />
        <WallLabels />
        <FurnitureLayer />
      </Canvas>
    </div>
  );
}