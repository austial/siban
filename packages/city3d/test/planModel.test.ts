import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { buildPlanModel, loadPlan, setPlanBase, type PlanData } from '../src/dollhouse/planModel';

// real traced plans from the Siban app: the dollhouse must build every one of them
const PLANS = path.resolve(__dirname, '../../../apps/siban/public/data/plans');
const files = fs.readdirSync(PLANS).filter((f) => f.endsWith('.json'));

afterEach(() => { vi.unstubAllGlobals(); setPlanBase('/data/plans/'); });

describe('loadPlan', () => {
  it('fetches <base><id>.json, honours setPlanBase, and caches', async () => {
    const fetch = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ id: url, scale: 1, levels: [] }) }));
    vi.stubGlobal('fetch', fetch);
    setPlanBase('/plans/');
    const a = await loadPlan('x');
    await loadPlan('x');
    expect(a.id).toBe('/plans/x.json');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('rejects on HTTP errors and does not cache the failure', async () => {
    let ok = false;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok, status: 404, json: async () => ({ id: 'y', scale: 1, levels: [] }) })));
    await expect(loadPlan('y')).rejects.toThrow('404');
    ok = true;
    await new Promise((r) => setTimeout(r, 0));
    await expect(loadPlan('y')).resolves.toMatchObject({ id: 'y' });
  });
});

describe('buildPlanModel', () => {
  it.each(files)('%s builds a sound model', (f) => {
    const data = JSON.parse(fs.readFileSync(path.join(PLANS, f), 'utf8')) as PlanData;
    const model = buildPlanModel(data, new THREE.Texture());
    expect(model.levels.length).toBe(data.levels.length);
    for (const root of model.levels) checkLevel(root);
    model.dispose();
  });
});

function checkLevel(root: THREE.Object3D) {
    expect(root).toBeInstanceOf(THREE.Object3D);
    root.updateMatrixWorld(true);
    let meshes = 0;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      const pos = m.geometry.getAttribute('position');
      expect(pos.count).toBeGreaterThan(0);
      for (let i = 0; i < pos.array.length; i++) expect(Number.isFinite(pos.array[i])).toBe(true);
    });
    expect(meshes).toBeGreaterThan(10);
    // a home is a few metres to a few tens of metres across, sitting on the floor
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(3); expect(size.x).toBeLessThan(60);
    expect(size.z).toBeGreaterThan(3); expect(size.z).toBeLessThan(60);
    expect(box.min.y).toBeGreaterThan(-0.6);
}
