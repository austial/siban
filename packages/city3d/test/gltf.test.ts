import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { createPlanKit, createModelBase } from '../src/kit';
import { createGltfModel, tagGltfNodes, unitPickVolumes } from '../src/gltf';
import { testBuilding } from './fixtures';

const renderer = { capabilities: { getMaxAnisotropy: () => 8 } } as unknown as THREE.WebGLRenderer;

describe('createPlanKit', () => {
  const kit = createPlanKit({ x: 10, y: 20 });
  it('places plan boxes around the site centre', () => {
    const m = kit.planBox(new THREE.MeshBasicMaterial(), [0, 4], [20, 30], 2, 8);
    expect(m.position.toArray()).toEqual([-8, 5, 5]);
    const p = (m.geometry as THREE.BoxGeometry).parameters;
    expect([p.width, p.height, p.depth]).toEqual([4, 6, 10]);
  });
  it('tiles facade UVs per metre so textures stay to scale', () => {
    const g = kit.uvBox(24, 12.6, 10, 12, 12.6);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    let maxU = 0;
    for (let i = 16; i < 20; i++) maxU = Math.max(maxU, uv.getX(i)); // +z face: width 24 / tile 12
    expect(maxU).toBeCloseTo(2, 6);
  });
  it('flat surfaces lie on the ground plane at their height', () => {
    const f = kit.flat(new THREE.MeshBasicMaterial(), [10, 14], [20, 22], 0.3);
    expect(f.position.toArray()).toEqual([2, 0.3, 1]);
    expect(f.rotation.x).toBeCloseTo(-Math.PI / 2);
  });
  it('trees are two instanced meshes, one instance per point', () => {
    const g = kit.trees([[0, 0], [5, 5], [9, 1]]);
    expect(g.children).toHaveLength(2);
    for (const c of g.children) expect((c as THREE.InstancedMesh).count).toBe(3);
  });
});

describe('createModelBase', () => {
  it('ghosts the building in structure views and restores it', () => {
    const base = createModelBase(renderer, testBuilding());
    const mat = new THREE.MeshStandardMaterial({ opacity: 1 });
    base.addBuilding(new THREE.Mesh(new THREE.BoxGeometry(), mat));
    base.model.setStructureMode('unit');
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBeCloseTo(0.12);
    base.model.setStructureMode('none');
    expect(mat.transparent).toBe(false);
    expect(mat.opacity).toBe(1);
    expect(base.pickables).toHaveLength(1);
    expect(base.pickables[0].userData.kind).toBe('tower');
  });
  it('drives night materials between their day and night glow', () => {
    const base = createModelBase(renderer, testBuilding());
    const mat = base.night(new THREE.MeshStandardMaterial(), 2, 0.1);
    base.model.setNight(1);
    expect(mat.emissiveIntensity).toBeCloseTo(2);
    base.model.setNight(0);
    expect(mat.emissiveIntensity).toBeCloseTo(0.1);
  });
});

function namedScene(names: string[]) {
  const s = new THREE.Group();
  for (const n of names) {
    const g = new THREE.Group(); g.name = n;
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    s.add(g);
  }
  return s;
}

describe('glTF node naming', () => {
  it('tags unit:/floor: nodes and reports names that match nothing', () => {
    const b = testBuilding();
    const scene = namedScene(['unit:A-101', 'UNIT_A-102', 'floor:3', 'unit:Z-999', 'floor:99', 'facade']);
    const t = tagGltfNodes(scene, b);
    expect([...t.units].sort()).toEqual(['A-101', 'A-102']);
    expect([...t.floors]).toEqual(['3']);
    expect(t.unknown).toEqual(['unit:Z-999', 'floor:99']);
    const meshOf = (n: string) => scene.getObjectByName(n)!.children[0];
    expect(meshOf('unit:A-101').userData).toMatchObject({ kind: 'unit', unitId: 'A-101' });
    expect(meshOf('floor:3').userData).toMatchObject({ kind: 'floor', floor: 3 });
    expect(meshOf('facade').userData.kind).toBeUndefined();
  });

  it('reads names GLTFLoader has sanitised (":" removed), and ignores look-alikes', () => {
    const scene = namedScene(['unitA-101', 'floor3', 'units', 'floorplan', 'unitA-999']);
    const t = tagGltfNodes(scene, testBuilding());
    expect([...t.units]).toEqual(['A-101']);
    expect([...t.floors]).toEqual(['3']);
    expect(t.unknown).toEqual([]); // no separator and no known id: just another mesh
  });

  it('hides pickOnly nodes but keeps them', () => {
    const scene = namedScene(['unit:A-101']);
    scene.children[0].userData.pickOnly = true;
    tagGltfNodes(scene, testBuilding());
    expect(((scene.children[0].children[0] as THREE.Mesh).material as THREE.Material).visible).toBe(false);
  });

  it('gives every unnamed home an invisible pick volume of its footprint and levels', () => {
    const b = testBuilding();
    const { group, missing } = unitPickVolumes(b, new Set(['A-101']));
    expect(missing).toHaveLength(b.units.length - 1);
    const v = group.children.find((c) => c.userData.unitId === 'A-203') as THREE.Mesh;
    const u = b.units.find((x) => x.id === 'A-203')!;
    expect(v.position.toArray()).toEqual([(u.rect.x[0] + u.rect.x[1]) / 2 - 10, 7 + 1.5, (u.rect.y[0] + u.rect.y[1]) / 2 - 10]);
    expect((v.geometry as THREE.BoxGeometry).parameters.height).toBeCloseTo(3 - 0.16); // inset so real surfaces win ties
    expect(((v.material as THREE.Material).visible)).toBe(false);
  });
});

describe('createGltfModel', () => {
  it('loads a scene, wires named homes and falls back for the rest', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const b = testBuilding();
    const model = createGltfModel(renderer, b, { scene: namedScene(['unit:A-101', 'unit:A-102', 'shell']) });
    const info = await model.ready;
    expect(info).toMatchObject({ units: 16, namedUnits: 2 });
    expect(info.fallbackUnits).toHaveLength(14);
    const kinds = model.pickables.map((p) => p.userData.kind);
    expect(kinds.filter((k) => k === 'unit')).toHaveLength(16);
    expect(kinds.filter((k) => k === 'tower')).toHaveLength(1);
    warn.mockRestore();
  });

  it('matches ids GLTFLoader sanitised (/ and . removed)', () => {
    const b = testBuilding();
    b.units[0] = { ...b.units[0], id: 'A-101/A' };
    const t = tagGltfNodes(namedScene(['unitA-101A']), b);
    expect([...t.units]).toEqual(['A-101/A']);
  });

  it('when meshes carry roles, only those (and named homes) are pickable', async () => {
    const scene = namedScene(['unit:A-101', 'shell', 'tree']);
    scene.getObjectByName('shell')!.children[0].userData.kind = 'tower';
    const model = createGltfModel(renderer, testBuilding(), { scene });
    await model.ready;
    const kinds = model.pickables.filter((p) => p.userData.kind !== 'unit' || !p.userData.pickOnly).map((p) => p.userData.kind);
    expect(kinds.sort()).toEqual(['tower', 'unit']);
  });

  it('meshes split from a multi-material node inherit its role and pickability', async () => {
    const scene = new THREE.Group();
    const node = new THREE.Group(); node.userData = { kind: 'tower', pickable: true };
    node.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    const deco = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); deco.userData = { pickable: false };
    scene.add(node, deco);
    const model = createGltfModel(renderer, testBuilding(), { scene });
    await model.ready;
    const shell = model.pickables.filter((p) => p.userData.kind === 'tower');
    expect(shell).toHaveLength(2);
    expect(model.pickables.includes(deco)).toBe(false);
  });

  it('rejects without a url or a scene', async () => {
    const onError = vi.fn();
    await expect(createGltfModel(renderer, testBuilding(), { onError }).ready).rejects.toThrow(/url or scene/);
  });
});
