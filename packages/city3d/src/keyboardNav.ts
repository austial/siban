import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Shared keyboard navigation for the 3D views (Siban explorer + GIFT City map).
//   Space tap            → onSpaceTap (each view decides: e.g. building ↔ surroundings)
//   Space hold + drag    → left mouse button pans instead of orbiting
//   W A S D / arrows     → move across the ground
//   Q / E                → rotate,   R / F → tilt,   Z / X or + / − → zoom,   Shift → faster
// Keys only act while the view's container has focus (click it, or Tab to it), so
// Space / arrows never scroll the page while you are exploring.

export interface KeyNavOptions {
  container: HTMLElement;
  dom: HTMLElement;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  onSpaceTap?: () => void;
  onSpaceHold?: (held: boolean) => void;
  /** other keys; return true when handled (default is prevented) */
  onKey?: (code: string, e: KeyboardEvent) => boolean;
  onFocusChange?: (focused: boolean) => void;
  /** called whenever the user starts moving (cancel fly-to animations, tours…) */
  onInteract?: () => void;
  /** zoom handler (log-distance step, + = in); defaults to changing the orbit radius */
  zoom?: (amount: number) => void;
}

const MOVE = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyZ', 'KeyX', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
  'ShiftLeft', 'ShiftRight',
]);

export function createKeyboardNav(o: KeyNavOptions) {
  const { container, dom, camera, controls } = o;
  if (!container.hasAttribute('tabindex')) container.tabIndex = 0;
  const keys = new Set<string>();
  let space = { held: false, t: 0, dragged: false };
  let down: { x: number; y: number } | null = null;

  const setSpace = (held: boolean) => {
    space.held = held;
    controls.mouseButtons.LEFT = held ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    container.classList.toggle('space-pan', held);
    o.onSpaceHold?.(held);
  };

  const onPointerDown = (e: PointerEvent) => {
    container.focus({ preventScroll: true });
    down = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (down && space.held && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 3) space.dragged = true;
  };
  const onPointerUp = () => { down = null; };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) { space = { held: true, t: performance.now(), dragged: false }; setSpace(true); }
      return;
    }
    if (MOVE.has(e.code)) { e.preventDefault(); keys.add(e.code); o.onInteract?.(); return; }
    if (e.code === 'Escape') { container.blur(); return; }
    if (o.onKey?.(e.code, e)) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      e.preventDefault();
      const quick = performance.now() - space.t < 280 && !space.dragged;
      setSpace(false);
      if (quick) o.onSpaceTap?.();
      return;
    }
    keys.delete(e.code);
  };
  const onFocus = () => { container.classList.add('focused'); o.onFocusChange?.(true); };
  const onBlur = () => { keys.clear(); if (space.held) setSpace(false); container.classList.remove('focused'); o.onFocusChange?.(false); };

  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  container.addEventListener('keydown', onKeyDown);
  container.addEventListener('keyup', onKeyUp);
  container.addEventListener('focus', onFocus);
  container.addEventListener('blur', onBlur);

  const sph = new THREE.Spherical();
  const off = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const mv = new THREE.Vector3();

  let zoomLater = 0;
  function update(dt: number) {
    if (!keys.size) return;
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.6 : 1;
    off.copy(camera.position).sub(controls.target);
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    right.crossVectors(fwd, camera.up).normalize();
    const step = Math.max(25, off.length()) * 0.9 * dt * fast;
    mv.set(0, 0, 0);
    if (keys.has('KeyW') || keys.has('ArrowUp')) mv.addScaledVector(fwd, step);
    if (keys.has('KeyS') || keys.has('ArrowDown')) mv.addScaledVector(fwd, -step);
    if (keys.has('KeyD') || keys.has('ArrowRight')) mv.addScaledVector(right, step);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mv.addScaledVector(right, -step);
    controls.target.add(mv);
    if (o.bounds) {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, o.bounds.minX, o.bounds.maxX);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, o.bounds.minZ, o.bounds.maxZ);
    }
    sph.setFromVector3(off);
    if (keys.has('KeyQ')) sph.theta += 1.3 * dt * fast;
    if (keys.has('KeyE')) sph.theta -= 1.3 * dt * fast;
    if (keys.has('KeyR')) sph.phi -= 0.8 * dt;
    if (keys.has('KeyF')) sph.phi += 0.8 * dt;
    const zin = keys.has('KeyZ') || keys.has('Equal') || keys.has('NumpadAdd');
    const zout = keys.has('KeyX') || keys.has('Minus') || keys.has('NumpadSubtract');
    if (o.zoom) { if (zin !== zout) zoomLater = (zin ? 1 : -1) * 1.5 * dt * fast; }
    else {
      if (zin) sph.radius *= 1 - 1.4 * dt * fast;
      if (zout) sph.radius *= 1 + 1.4 * dt * fast;
    }
    sph.phi = THREE.MathUtils.clamp(sph.phi, 0.12, controls.maxPolarAngle);
    sph.radius = THREE.MathUtils.clamp(sph.radius, controls.minDistance, controls.maxDistance);
    off.setFromSpherical(sph);
    camera.position.copy(controls.target).add(off);
    if (zoomLater) { o.zoom!(zoomLater); zoomLater = 0; }
  }

  return {
    update,
    get spaceHeld() { return space.held; },
    focus() { container.focus({ preventScroll: true }); },
    dispose() {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('keydown', onKeyDown);
      container.removeEventListener('keyup', onKeyUp);
      container.removeEventListener('focus', onFocus);
      container.removeEventListener('blur', onBlur);
    },
  };
}

export type KeyboardNav = ReturnType<typeof createKeyboardNav>;
