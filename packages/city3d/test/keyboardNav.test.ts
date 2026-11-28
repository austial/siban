import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createKeyboardNav } from '../src/keyboardNav';

function setup(extra = {}) {
  const container = document.createElement('div');
  const dom = document.createElement('canvas');
  container.appendChild(dom); document.body.appendChild(container);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
  camera.position.set(0, 50, 100);
  const controls = new OrbitControls(camera, dom);
  controls.minDistance = 5; controls.maxDistance = 400;
  const nav = createKeyboardNav({ container, dom, camera, controls, bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 }, ...extra });
  const key = (type: 'keydown' | 'keyup', code: string) => container.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  return { container, camera, controls, nav, key };
}

describe('createKeyboardNav', () => {
  it('W moves the view forward, and stays inside the bounds', () => {
    const { camera, controls, nav, key } = setup();
    camera.lookAt(0, 0, 0);
    key('keydown', 'KeyW');
    for (let i = 0; i < 600; i++) nav.update(1 / 60);
    key('keyup', 'KeyW');
    expect(controls.target.z).toBeLessThan(0);
    expect(controls.target.z).toBeGreaterThanOrEqual(-50);
  });

  it('a quick Space tap fires onSpaceTap, a hold switches left-drag to pan', () => {
    const onSpaceTap = vi.fn(), onSpaceHold = vi.fn();
    const { controls, key } = setup({ onSpaceTap, onSpaceHold });
    key('keydown', 'Space');
    expect(controls.mouseButtons.LEFT).toBe(THREE.MOUSE.PAN);
    key('keyup', 'Space');
    expect(onSpaceTap).toHaveBeenCalledOnce();
    expect(controls.mouseButtons.LEFT).toBe(THREE.MOUSE.ROTATE);
    expect(onSpaceHold).toHaveBeenCalledWith(true);
  });

  it('Z/X use the zoom hook when one is given', () => {
    const zoom = vi.fn();
    const { nav, key } = setup({ zoom });
    key('keydown', 'KeyZ'); nav.update(0.1); key('keyup', 'KeyZ');
    key('keydown', 'KeyX'); nav.update(0.1); key('keyup', 'KeyX');
    expect(zoom.mock.calls[0][0]).toBeGreaterThan(0);
    expect(zoom.mock.calls[1][0]).toBeLessThan(0);
  });

  it('other keys go to onKey', () => {
    const onKey = vi.fn(() => true);
    const { key } = setup({ onKey });
    key('keydown', 'KeyL');
    expect(onKey).toHaveBeenCalledWith('KeyL', expect.anything());
  });
});
