import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { planFlight } from '../src/flightPath';

const tower = new THREE.Box3(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 120, 20));
const opts = { boxes: [tower], hard: 2.5, soft: 8, floorY: 3 };

function samples(curve: THREE.Curve<THREE.Vector3>, n = 400) {
  return Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(i / n));
}

describe('planFlight', () => {
  it('flies straight when nothing is in the way', () => {
    const p0 = new THREE.Vector3(-100, 40, 60), p1 = new THREE.Vector3(100, 40, 60);
    const c = planFlight(p0, p1, opts);
    expect(c.type).toBe('LineCurve3');
    expect(c.getLength()).toBeCloseTo(200, 3);
  });

  it('routes round a tower that blocks the straight line', () => {
    const p0 = new THREE.Vector3(-80, 30, 0), p1 = new THREE.Vector3(80, 30, 0);
    const c = planFlight(p0, p1, opts);
    const hard = tower.clone().expandByScalar(2.5);
    for (const p of samples(c)) expect(hard.containsPoint(p)).toBe(false);
    expect(c.getPointAt(0).distanceTo(p0)).toBeLessThan(1e-6);
    expect(c.getPointAt(1).distanceTo(p1)).toBeLessThan(1e-6);
    expect(c.getLength()).toBeGreaterThan(160); // had to detour
    expect(c.getLength()).toBeLessThan(260); // but not absurdly
  });

  it('never dips below the floor height', () => {
    const p0 = new THREE.Vector3(-60, 5, -60), p1 = new THREE.Vector3(60, 5, 60);
    for (const p of samples(planFlight(p0, p1, opts))) expect(p.y).toBeGreaterThanOrEqual(3 - 1e-6);
  });

  it('weaves between several towers without touching any', () => {
    const boxes = [-60, 0, 60].map((x) => new THREE.Box3(new THREE.Vector3(x - 15, 0, -15), new THREE.Vector3(x + 15, 100, 15)));
    const c = planFlight(new THREE.Vector3(-120, 20, 0), new THREE.Vector3(120, 20, 0), { ...opts, boxes });
    const hard = boxes.map((b) => b.clone().expandByScalar(2.5));
    for (const p of samples(c, 800)) expect(hard.some((b) => b.containsPoint(p))).toBe(false);
  });
});
