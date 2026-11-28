import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Zoom toward the surface under the pointer, shared by the explorer, the GIFT City map and
// the dollhouse.
//
// OrbitControls zooms by shrinking the distance to its orbit target, a point it re-places on
// the view axis after every step. Scrolling therefore creeps toward that point and stops at
// minDistance from it, often well short of what is under the cursor, so zoom "runs out".
// Here the wheel (and the keyboard, and the start of a pinch) instead anchors on the real
// surface under the pointer and glides toward it; the zoom limits apply to that surface.
// The camera moves along the pointer ray, so the point under the cursor stays put.

export interface SurfaceZoomOptions {
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  /** element that receives the wheel (the canvas) */
  dom: HTMLElement;
  /** meshes the pointer can land on (keep it to big, solid things: buildings, ground, floors) */
  surfaces: () => THREE.Object3D[];
  /** height of the ground plane, used when the pointer hits no mesh */
  groundY?: number;
  /** closest the camera gets to the surface under the pointer (m); default controls.minDistance */
  minDistance?: number;
  /** wheel sensitivity: share of the distance covered per 100 px of scroll; default 0.22 */
  speed?: number;
  /** keep the camera this far above the ground (unless the scene allows the camera below) */
  groundClearance?: number;
  /** keep the camera inside this box (x/z), like the keyboard bounds */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** the scene: userData.allowCameraBelow lets the camera through the ground (see-through views) */
  scene?: THREE.Object3D;
  /** called on every zoom input (cancel fly-to animations, idle auto-rotate…) */
  onInteract?: () => void;
}

const shown = (obj: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = obj; p; p = p.parent) if (!p.visible) return false;
  const m = (obj as THREE.Mesh).material as THREE.Material | undefined;
  return !(m && !Array.isArray(m) && m.transparent && m.opacity < 0.35); // see-through ghosts don't catch the zoom
};

export function createSurfaceZoom(o: SurfaceZoomOptions) {
  const { camera, controls, dom } = o;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(o.groundY ?? 0));
  const anchor = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  let haveAnchor = false;
  let pending = 0; // log-distance still to travel (+ = in)
  let lastInput = 0;
  let lastX = -1e9, lastY = -1e9;

  const minDist = () => o.minDistance ?? controls.minDistance;

  /** find the surface under a screen point (client px) and keep it as the zoom anchor */
  function aim(clientX: number, clientY: number) {
    const r = dom.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(o.surfaces(), false).find((h) => shown(h.object));
    if (hit) anchor.copy(hit.point);
    else if (ray.ray.intersectPlane(plane, tmp) && tmp.distanceTo(camera.position) < (controls.maxDistance || 1e5) * 1.5) anchor.copy(tmp);
    else anchor.copy(camera.position).addScaledVector(ray.ray.direction, Math.max(camera.position.distanceTo(controls.target), minDist() * 4));
    haveAnchor = true;
    lastX = clientX; lastY = clientY;
  }

  /** put the orbit pivot on the view axis at the anchor's depth, so orbiting turns about what you zoomed to */
  function pivotToAnchor() {
    camera.getWorldDirection(fwd);
    const depth = Math.max(minDist(), tmp.copy(anchor).sub(camera.position).dot(fwd));
    controls.target.copy(camera.position).addScaledVector(fwd, depth);
  }

  function onWheel(e: WheelEvent) {
    if (!(e.target instanceof Node) || !dom.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // OrbitControls' own wheel zoom is replaced, pinch is kept
    if (!controls.enabled || !controls.enableZoom) return;
    o.onInteract?.();
    const now = performance.now();
    // re-aim when a new gesture starts or the pointer has moved
    if (!haveAnchor || now - lastInput > 220 || Math.hypot(e.clientX - lastX, e.clientY - lastY) > 6) aim(e.clientX, e.clientY);
    lastInput = now;
    let dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    if (e.ctrlKey) dy *= 4; // trackpad pinch arrives as ctrl + wheel with small deltas
    dy = THREE.MathUtils.clamp(dy, -240, 240);
    pending += (-dy / 100) * (o.speed ?? 0.22) * 1.6;
  }

  // two-finger pinch: OrbitControls dollies toward its target, so put the target on the surface first
  function onTouchStart(e: TouchEvent) {
    if (e.touches.length !== 2) return;
    const x = (e.touches[0].clientX + e.touches[1].clientX) / 2, y = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    aim(x, y);
    pivotToAnchor();
  }

  // window capture runs before any listener on the canvas itself (OrbitControls' wheel zoom),
  // whatever order they were added in
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  dom.addEventListener('touchstart', onTouchStart, { passive: true });

  /** move the camera along the anchor ray by a log-distance step (+ = closer); returns false at a limit */
  function step(logStep: number) {
    const d = camera.position.distanceTo(anchor);
    if (d < 1e-6) return false;
    const want = THREE.MathUtils.clamp(d * Math.exp(-logStep), minDist(), controls.maxDistance || Infinity);
    const move = d - want;
    if (Math.abs(move) < 1e-4) return false;
    tmp.copy(anchor).sub(camera.position).normalize().multiplyScalar(move);
    const next = camera.position.clone().add(tmp);
    const floor = (o.groundY ?? 0) + (o.groundClearance ?? 0.6);
    if (!o.scene?.userData.allowCameraBelow && next.y < floor && move > 0) return false;
    if (o.bounds && (next.x < o.bounds.minX || next.x > o.bounds.maxX || next.z < o.bounds.minZ || next.z > o.bounds.maxZ) && move < 0) return false;
    camera.position.copy(next);
    pivotToAnchor();
    return true;
  }

  /** run once per frame, before controls.update() */
  function update(dt: number) {
    if (Math.abs(pending) < 1e-4) { pending = 0; return; }
    const part = pending * (1 - Math.exp(-dt * 16)); // glide: ~95 % of a scroll lands in 0.2 s
    pending -= part;
    if (!step(part)) pending = 0;
  }

  /** zoom from code (keyboard): amount in log-distance (+ = in), aimed at a screen point or the centre */
  function zoomBy(amount: number, clientX?: number, clientY?: number) {
    const r = dom.getBoundingClientRect();
    const x = clientX ?? r.left + r.width / 2, y = clientY ?? r.top + r.height / 2;
    if (!haveAnchor || performance.now() - lastInput > 220 || Math.hypot(x - lastX, y - lastY) > 6) aim(x, y);
    lastInput = performance.now();
    step(amount);
  }

  return {
    update,
    zoomBy,
    /** forget the anchor (call after a fly-to or view change) */
    reset() { haveAnchor = false; pending = 0; },
    dispose() {
      window.removeEventListener('wheel', onWheel, { capture: true });
      dom.removeEventListener('touchstart', onTouchStart);
    },
  };
}
