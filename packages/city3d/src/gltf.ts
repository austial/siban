import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createModelBase } from './kit';
import { indexBuilding, type Building, type BuildingModel } from './building';
import { DEV } from './env';

// =============================================================================
// A building from an architect's glTF / GLB.
//
// Node naming convention (case-insensitive prefix, the rest is the id from the building data):
//   unit:<homeId>   e.g. unit:A-1204  — that home's geometry; clicking it selects the home
//   floor:<floorId> e.g. floor:12     — that floor's geometry; clicking it selects the floor
// Any other mesh is treated as the building's shell: a click maps its height to a floor and
// its position to a home, using the building data.
//
// Homes with no `unit:` node get an invisible pick volume from the data (footprint × levels),
// so every home stays clickable; in DEV a warning lists them. A node carrying the glTF extra
// `pickOnly: true` is kept for picking but not drawn.
// =============================================================================

export interface GltfModelOptions {
  /** URL of the .glb / .gltf */
  url?: string;
  /** an already-loaded scene (tests, or a model built in code) */
  scene?: THREE.Object3D;
  /** turn the model round the vertical axis (radians) after loading */
  rotationY?: number;
  /** shift the model (scene metres) after loading */
  offset?: [number, number, number];
  /** called when the model is in place, with homes that fell back to data volumes */
  onLoad?(info: { units: number; namedUnits: number; namedFloors: number; fallbackUnits: string[] }): void;
  onError?(err: unknown): void;
}

export interface GltfModel extends BuildingModel {
  /** resolves when the glTF is loaded and wired */
  ready: Promise<{ units: number; namedUnits: number; namedFloors: number; fallbackUnits: string[] }>;
}

// GLTFLoader sanitises node names and drops ':' — "unit:A-1204" arrives as "unitA-1204" — so the
// separator is optional; without one, the rest must be a known id (a group called "units" is not a home)
const UNIT_RE = /^unit([:_])?(.+)$/i;
const FLOOR_RE = /^floor([:_])?(.+)$/i;

/** Read a glTF scene's floor:/unit: nodes and mark their meshes for picking. */
export function tagGltfNodes(scene: THREE.Object3D, b: Building) {
  const ix = indexBuilding(b);
  // GLTFLoader strips . : / [ ] from names and turns spaces into _, so ids are matched both ways
  const clean = (t: string) => THREE.PropertyBinding.sanitizeNodeName(t);
  const bySanitized = new Map(b.units.map((u) => [clean(u.id), u.id]));
  const unitId = (raw: string) => (ix.unit(raw) ? raw : bySanitized.get(raw) ?? bySanitized.get(clean(raw)));
  const units = new Set<string>(), floors = new Set<string>(), unknown: string[] = [];
  scene.traverse((node) => {
    const name = node.name || '';
    const mu = UNIT_RE.exec(name), mf = FLOOR_RE.exec(name);
    const floorOf = (k: string) => b.floors.find((f) => String(f.id).toLowerCase() === k.toLowerCase());
    if (mu && (mu[1] || unitId(mu[2]))) {
      const id = unitId(mu[2]);
      if (!id) { unknown.push(name); return; }
      units.add(id);
      node.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.userData = { ...o.userData, kind: 'unit', unitId: id }; });
    } else if (mf && (mf[1] || floorOf(mf[2]))) {
      const def = floorOf(mf[2]);
      if (!def) { unknown.push(name); return; }
      floors.add(String(def.id));
      node.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.kind !== 'unit') o.userData = { ...o.userData, kind: 'floor', floor: def.id }; });
    }
    if (node.userData?.pickOnly) node.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.visible = false;
    });
  });
  return { units, floors, unknown };
}

/** Invisible boxes for homes the glTF does not name, so every home can be clicked. */
export function unitPickVolumes(b: Building, skip: Set<string>) {
  const ix = indexBuilding(b);
  const group = new THREE.Group();
  group.name = 'pick-volumes';
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const missing: string[] = [];
  for (const u of b.units) {
    if (skip.has(u.id)) continue;
    missing.push(u.id);
    const y0 = ix.floorBase(u.levels[0]);
    const y1 = ix.floorBase(u.levels[u.levels.length - 1]) + ix.floorHeight(u.levels[u.levels.length - 1]);
    // inset 8 cm so the building's own surfaces (roof, slabs, facades) win exact ties
    const e = 0.08;
    const m = new THREE.Mesh(new THREE.BoxGeometry(u.rect.x[1] - u.rect.x[0] - 2 * e, y1 - y0 - 2 * e, u.rect.y[1] - u.rect.y[0] - 2 * e), mat);
    const [x, y, z] = ix.toScene((u.rect.x[0] + u.rect.x[1]) / 2, (y0 + y1) / 2, (u.rect.y[0] + u.rect.y[1]) / 2);
    m.position.set(x, y, z);
    m.userData = { kind: 'unit', unitId: u.id, pickOnly: true };
    group.add(m);
  }
  return { group, missing };
}

/** A BuildingModel that shows a glTF. Use it as `createModel: (r) => createGltfModel(r, building, { url })`. */
export function createGltfModel(renderer: THREE.WebGLRenderer, building: Building, opts: GltfModelOptions): GltfModel {
  const base = createModelBase(renderer, building);
  const holder = new THREE.Group();
  holder.name = 'gltf';
  base.root.add(holder);

  const place = (scene: THREE.Object3D) => {
    if (opts.rotationY) scene.rotation.y = opts.rotationY;
    if (opts.offset) scene.position.set(...opts.offset);
    // glTF carries no shadow flags or anisotropy: cast/receive shadows and sharpen textures at grazing angles
    const aniso = renderer.capabilities.getMaxAnisotropy();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const k of ['map', 'emissiveMap', 'roughnessMap', 'normalMap', 'alphaMap'] as const) {
          const t = (mat as THREE.MeshStandardMaterial)[k];
          if (t) t.anisotropy = aniso;
        }
      }
    });
    const tags = tagGltfNodes(scene, building);
    // which meshes a click can hit: extras.pickable when the file says (our exporter does),
    // else the meshes with a role (extras.kind: tower / podium / balcony …), else all of them
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    // multi-material meshes come back as a group of one mesh per material, with the extras on
    // the group: give each mesh its nearest ancestor's role and pickability
    for (const m of meshes) for (const key of ['kind', 'pickable', 'unitId', 'floor'] as const) {
      if (m.userData[key] !== undefined) continue;
      for (let p = m.parent; p && p !== scene.parent; p = p.parent) if (p.userData?.[key] !== undefined) { m.userData[key] = p.userData[key]; break; }
    }
    const named = (m: THREE.Object3D) => m.userData.kind === 'unit' || m.userData.kind === 'floor';
    const explicit = meshes.some((m) => typeof m.userData.pickable === 'boolean');
    const roles = meshes.some((m) => m.userData.kind && !named(m));
    const pickable = (m: THREE.Mesh) => named(m) || (explicit ? m.userData.pickable === true : roles ? !!m.userData.kind : true);
    const decor = new Set(meshes.filter((m) => !pickable(m)));
    base.addBuilding(scene, 'tower');
    for (let i = base.pickables.length - 1; i >= 0; i--) if (decor.has(base.pickables[i] as THREE.Mesh)) base.pickables.splice(i, 1);
    holder.add(scene);
    // emissive materials glow at dusk
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        const s = mat as THREE.MeshStandardMaterial;
        if (s.isMeshStandardMaterial && s.emissive && (s.emissive.r + s.emissive.g + s.emissive.b > 0 || s.emissiveMap)) {
          const day = s.emissiveIntensity;
          base.night(s, Math.max(1, day * 6), day);
        }
      }
    });
    const vol = unitPickVolumes(building, tags.units);
    base.root.add(vol.group);
    vol.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) base.pickables.push(o); });
    const info = { units: building.units.length, namedUnits: tags.units.size, namedFloors: tags.floors.size, fallbackUnits: vol.missing };
    if (DEV && (vol.missing.length || tags.unknown.length)) {
      console.warn(`[city3d] ${building.id}.glb: ${vol.missing.length} of ${building.units.length} homes have no unit:<id> node and use data volumes`
        + (vol.missing.length ? ` (e.g. ${vol.missing.slice(0, 8).join(', ')}${vol.missing.length > 8 ? ', …' : ''})` : '')
        + (tags.unknown.length ? `; unknown ids in node names: ${tags.unknown.slice(0, 8).join(', ')}` : ''));
    }
    opts.onLoad?.(info);
    return info;
  };

  const ready = opts.scene
    ? Promise.resolve(place(opts.scene))
    : new Promise<ReturnType<typeof place>>((res, rej) => {
      if (!opts.url) { rej(new Error('createGltfModel: url or scene is required')); return; }
      new GLTFLoader().load(opts.url, (g) => res(place(g.scene)), undefined, (e) => { opts.onError?.(e); rej(e); });
    });
  ready.catch(() => { /* reported through onError */ });
  return { ...base.model, ready };
}
