import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSurfaceZoom } from '../src/surfaceZoom';

function setup(min = 2, max = 500) {
  const dom = document.createElement('div');
  dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON() {} }) as DOMRect;
  document.body.appendChild(dom);
  const camera = new THREE.PerspectiveCamera(40, 800 / 600, 0.1, 5000);
  camera.position.set(0, 60, 200);
  const controls = new OrbitControls(camera, dom);
  controls.minDistance = min; controls.maxDistance = max;
  controls.target.set(0, 0, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  // a wall facing the camera, 120 m in front of it
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial());
  wall.position.set(0, 0, 80); wall.lookAt(camera.position); wall.updateMatrixWorld();
  const scene = new THREE.Scene(); scene.add(wall);
  const zoom = createSurfaceZoom({ camera, controls, dom, scene, surfaces: () => [wall], groundY: -1000 });
  return { dom, camera, controls, wall, zoom };
}
const run = (zoom: { update(dt: number): void }, s = 2) => { for (let t = 0; t < s; t += 1 / 60) zoom.update(1 / 60); };
const wheel = (dom: HTMLElement, deltaY: number, n: number) => {
  for (let i = 0; i < n; i++) {
    // happy-dom's WheelEvent ignores the mouse fields, so set them as a browser would
    const e = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true });
    for (const [k, v] of Object.entries({ clientX: 400, clientY: 300, deltaMode: 0, ctrlKey: false })) Object.defineProperty(e, k, { value: v });
    dom.dispatchEvent(e);
  }
};

describe('createSurfaceZoom', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('scrolling in reaches minDistance from the surface under the pointer, not the old orbit target', () => {
    const { dom, camera, wall, zoom } = setup(2);
    for (let k = 0; k < 12; k++) { wheel(dom, -240, 5); run(zoom, 0.5); }
    const dist = new THREE.Ray(camera.position, camera.getWorldDirection(new THREE.Vector3()))
      .intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).applyQuaternion(wall.quaternion), wall.position), new THREE.Vector3());
    expect(dist).not.toBeNull();
    expect(camera.position.distanceTo(dist!)).toBeGreaterThan(1.9);
    expect(camera.position.distanceTo(dist!)).toBeLessThan(2.5);
  });

  it('scrolling out stops at maxDistance', () => {
    const { dom, camera, wall, zoom } = setup(2, 300);
    for (let k = 0; k < 20; k++) { wheel(dom, 240, 5); run(zoom, 0.5); }
    const d = camera.position.distanceTo(wall.position);
    expect(d).toBeLessThanOrEqual(300 + 1);
    expect(d).toBeGreaterThan(250);
  });

  it('keeps the camera above the ground', () => {
    const dom = document.createElement('div');
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 }) as DOMRect;
    document.body.appendChild(dom);
    const camera = new THREE.PerspectiveCamera(40, 4 / 3, 0.1, 5000);
    camera.position.set(0, 30, 60); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const controls = new OrbitControls(camera, dom); controls.minDistance = 0.5; controls.maxDistance = 1000;
    const zoom = createSurfaceZoom({ camera, controls, dom, surfaces: () => [], groundY: 0, groundClearance: 0.6 });
    for (let k = 0; k < 30; k++) { wheel(dom, -240, 5); run(zoom, 0.5); }
    expect(camera.position.y).toBeGreaterThanOrEqual(0.6 - 1e-6);
  });

  it('keyboard zoomBy moves toward the screen centre surface', () => {
    const { camera, wall, zoom } = setup(2);
    const before = camera.position.distanceTo(wall.position);
    zoom.zoomBy(0.5);
    expect(camera.position.distanceTo(wall.position)).toBeLessThan(before);
  });

  it('dispose removes the wheel handler', () => {
    const { dom, camera, controls, zoom } = setup();
    zoom.dispose();
    controls.dispose(); // its own wheel zoom would otherwise take over
    const p = camera.position.clone();
    wheel(dom, -240, 5); run(zoom, 0.5);
    expect(camera.position.distanceTo(p)).toBe(0);
  });
});
