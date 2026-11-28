import type * as THREE from 'three';

// A 3D scene the DEV checker (@austial/city3d/dev) can inspect. Scenes register themselves:
//   if (DEV) (window.__check3dTargets ??= new Map()).set('name', () => ({ scene, camera, ... }))
// and delete the entry when disposed.
export interface CheckTarget {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls?: { minDistance: number; maxDistance: number; maxPolarAngle: number; target: THREE.Vector3 };
  /** DOM layer holding this scene's HTML labels */
  labels?: HTMLElement | null;
  /** height of the walkable ground (m); things wholly below it are flagged unless marked belowGround */
  groundY?: number;
  /** draw one frame with everything current (labels placed, animations settled) */
  render: () => void;
}

declare global {
  interface Window {
    __check3d?: unknown;
    __check3dTargets?: Map<string, () => CheckTarget>;
  }
}
