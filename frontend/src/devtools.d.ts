// DEV-only Debug-Handles für die headless E2E-Tests (frontend/test-*.mjs).
// Werden nur unter import.meta.env.DEV gesetzt (main.tsx, scene/Scene.tsx).
declare global {
  interface Window {
    __store?: typeof import('./store').useStore;
    __worldToScreen?: (x: number, z: number) => { x: number; y: number };
    __cameraPos?: () => { x: number; y: number; z: number };
    __pick?: (sx: number, sy: number) => { geo: string; pos: number[]; dist: number }[];
  }
}

export {};
