/** Shared reference to the scene's OrbitControls (set via ref on <OrbitControls>). */
let orbitControls: any = null;

export function setOrbitControls(c: any) {
  orbitControls = c;
}

export function getOrbitControls(): any {
  return orbitControls;
}