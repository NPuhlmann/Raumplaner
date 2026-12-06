import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import type { OrbitControls } from 'three-stdlib';
import { useStore } from '../store';
import { InteractionPlane, PendingCustomOutline, PendingDimension, RubberBand, SceneSetup } from './InteractionPlane';
import { Walls, PendingWall, RotateHandle } from './Walls';
import { DragBridge } from './DragController';
import { Doors, PendingDoor, Dimensions, WallLabels } from './DoorsDimensions';
import { FurnitureLayer } from './Furniture';
import { setHtmlPortalTarget } from './htmlPortal';

function ViewSync() {
  const viewMode = useStore((s) => s.viewMode);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControls | null;

  // DEV-only helpers for headless interaction tests
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__worldToScreen = (x: number, z: number, y = 1) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((v.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - v.y) / 2) * rect.height,
      };
    };
    window.__cameraPos = () => ({ ...camera.position });
    window.__pick = (sx: number, sy: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((sx - rect.left) / rect.width) * 2 - 1, -(((sy - rect.top) / rect.height) * 2 - 1));
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(scene.children, true).slice(0, 6).map((i) => ({
        geo: (i.object as THREE.Mesh).geometry?.type,
        pos: i.object.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)),
        dist: +i.distance.toFixed(2),
      }));
    };
    return () => {
      delete window.__worldToScreen;
      delete window.__cameraPos;
      delete window.__pick;
    };
  }, [camera, gl, scene]);
  useEffect(() => {
    if (viewMode === 'top') {
      camera.position.set(0, 25, 0.0001);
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
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 45, position: [0, 25, 0.0001] }} style={{ background: '#e8e4dc' }}>
        <ViewSync />
        <SceneSetup />
        <DragBridge />
        <InteractionPlane />
        <RubberBand />
        <Walls />
        <PendingWall />
        <Doors />
        <PendingDoor />
        <Dimensions />
        <PendingDimension />
        <PendingCustomOutline />
        <WallLabels />
        <RotateHandle />
        <FurnitureLayer />
      </Canvas>
    </div>
  );
}