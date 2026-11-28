import * as THREE from 'three';
import * as T from './textures';
import { buildSurroundings, type CityData } from './surroundings';
import type { Building, BuildingModel } from './building';

// =============================================================================
// Helpers for building a model in plan coordinates (x east, y south, metres), the way the
// architect's drawings read. The scene puts building.site.center at the origin.
// =============================================================================

export interface PlanKit {
  /** plan point + height → scene position */
  W(px: number, h: number, py: number): THREE.Vector3;
  /** a box whose UVs tile every `tw` × `th` metres (facades stay to scale), v offset by yBase − vRef */
  uvBox(w: number, h: number, d: number, tw: number, th: number, yBase?: number, vRef?: number): THREE.BoxGeometry;
  /** a box spanning plan x/y and heights h0–h1; tile: [tw, th] for scaled facade UVs */
  planBox(mat: THREE.Material | THREE.Material[], x: [number, number], y: [number, number], h0: number, h1: number, opts?: { tile?: [number, number]; vRef?: number }): THREE.Mesh;
  /** a flat rectangle at height h (a lawn, a deck, a pool surface) */
  flat(mat: THREE.Material, x: [number, number], y: [number, number], h: number): THREE.Mesh;
  /** low-poly trees at plan points: an InstancedMesh of trunks and one of crowns */
  trees(points: [number, number][], opts?: { y?: number; scale?: number; seed?: number }): THREE.Group;
  /** a sign plane (texture on both faces) centred at a plan point, facing ry radians */
  sign(map: THREE.Texture, w: number, h: number, px: number, y: number, py: number, ry?: number, opts?: { emissive?: number }): THREE.Mesh;
  /** a texture copy with its own repeat */
  repeat(t: THREE.Texture, x: number, y: number): THREE.Texture;
}

export function createPlanKit(center: { x: number; y: number }): PlanKit {
  const CX = center.x, CZ = center.y;
  const kit: PlanKit = {
    W: (px, h, py) => new THREE.Vector3(px - CX, h, py - CZ),
    uvBox(w, h, d, tw, th, yBase = 0, vRef = 0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
        const k = f * 4 + i;
        let v = (uv.getY(k) * dims[f][1]) / th;
        if (f !== 2 && f !== 3) v += (yBase - vRef) / th;
        uv.setXY(k, (uv.getX(k) * dims[f][0]) / tw, v);
      }
      return geo;
    },
    planBox(mat, x, y, h0, h1, opts = {}) {
      const w = x[1] - x[0], d = y[1] - y[0], h = h1 - h0;
      const geo = opts.tile ? kit.uvBox(w, h, d, opts.tile[0], opts.tile[1], h0, opts.vRef ?? h0) : new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(geo, mat);
      m.position.set((x[0] + x[1]) / 2 - CX, (h0 + h1) / 2, (y[0] + y[1]) / 2 - CZ);
      m.castShadow = m.receiveShadow = true;
      return m;
    },
    flat(mat, x, y, h) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x[1] - x[0], y[1] - y[0]), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((x[0] + x[1]) / 2 - CX, h, (y[0] + y[1]) / 2 - CZ);
      m.receiveShadow = true;
      return m;
    },
    trees(points, { y = 0, scale = 1, seed = 7 } = {}) {
      let a = seed;
      const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      const g = new THREE.Group();
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.25, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9 }), points.length);
      const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.6, 0), new THREE.MeshStandardMaterial({ color: 0x5c8a3e, roughness: 0.85, flatShading: true }), points.length);
      const o = new THREE.Object3D(), c = new THREE.Color();
      points.forEach(([px, py], i) => {
        const s = scale * (0.8 + rnd() * 0.5);
        o.position.set(px - CX, y + 1.3 * s, py - CZ); o.scale.setScalar(s); o.rotation.set(0, 0, 0); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
        o.position.set(px - CX, y + 3.6 * s, py - CZ); o.rotation.set(0, rnd() * 6, 0); o.updateMatrix(); crown.setMatrixAt(i, o.matrix);
        c.setHSL(0.26 + rnd() * 0.05, 0.38, 0.32 + rnd() * 0.08); crown.setColorAt(i, c);
      });
      trunk.castShadow = crown.castShadow = true;
      g.add(trunk, crown);
      return g;
    },
    sign(map, w, h, px, y, py, ry = 0, { emissive = 0.25 } = {}) {
      const mat = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.25, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: emissive, side: THREE.DoubleSide, roughness: 0.4 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(px - CX, y, py - CZ);
      m.rotation.y = ry;
      return m;
    },
    repeat(t, x, y) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; },
  };
  return kit;
}

// -----------------------------------------------------------------------------
// A model base: root, ground, night lighting, animation and city surroundings, with a default
// structure view that ghosts the building. A building adds its geometry to `root` (or a group
// passed to `addSite`/`addBuilding`) and returns `model`.
// -----------------------------------------------------------------------------

export interface ModelBase {
  kit: PlanKit;
  root: THREE.Group;
  /** parts that belong to the site (ground, landscaping): stay solid in structure views */
  addSite(...objs: THREE.Object3D[]): void;
  /** parts of the building itself: ghosted in structure views; pickable kind (default 'tower') */
  addBuilding(obj: THREE.Object3D, kind?: string): void;
  pickables: THREE.Object3D[];
  /** a material whose emissiveIntensity goes from `day` to `night` */
  night<M extends THREE.MeshStandardMaterial>(mat: M, night?: number, day?: number): M;
  /** run every frame */
  animate(fn: (dt: number) => void): void;
  model: BuildingModel;
}

export function createModelBase(renderer: THREE.WebGLRenderer, building: Building, opts: { ground?: boolean; carCount?: number; carRadius?: number } = {}): ModelBase {
  T.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  const kit = createPlanKit(building.site.center);
  const root = new THREE.Group();
  root.name = building.id;
  const pickables: THREE.Object3D[] = [];
  const nightMats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
  const animated: ((dt: number) => void)[] = [];
  const site = new Set<THREE.Object3D>();
  const buildingParts: THREE.Object3D[] = [];
  let nightT = 0;

  let ground: THREE.Mesh | undefined;
  if (opts.ground !== false) {
    const tex = T.grassTexture();
    tex.repeat.set(260, 260);
    ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ map: tex, color: 0xd9d0ad, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true;
    ground.userData.kind = 'ground';
    root.add(ground); site.add(ground);
  }

  // default structure view: the building turns to a faint ghost so the selected home,
  // basements or lift cores read through it
  const ghosted = new Map<THREE.Material, { transparent: boolean; opacity: number; depthWrite: boolean }>();
  let structure: 'none' | 'basement' | 'lifts' | 'unit' = 'none';
  function setStructureMode(mode: typeof structure) {
    const ghost = mode !== 'none';
    for (const part of buildingParts) part.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!mat.visible) continue;
        if (ghost) {
          if (!ghosted.has(mat)) ghosted.set(mat, { transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite });
          mat.transparent = true; mat.opacity = 0.12; mat.depthWrite = false;
        } else if (ghosted.has(mat)) {
          Object.assign(mat, ghosted.get(mat));
        }
        mat.needsUpdate = true;
      }
    });
    if (!ghost) ghosted.clear();
    if (ground) {
      const see = mode === 'basement' || mode === 'lifts';
      const gm = ground.material as THREE.MeshStandardMaterial;
      gm.transparent = see; gm.opacity = see ? 0.28 : 1; gm.depthWrite = !see; gm.needsUpdate = true;
    }
    structure = mode;
  }

  let surroundings: ReturnType<NonNullable<BuildingModel['attachSurroundings']>> | null = null;
  const base: ModelBase = {
    kit, root, pickables,
    addSite(...objs) { for (const o of objs) { root.add(o); site.add(o); } },
    addBuilding(obj, kind = 'tower') {
      root.add(obj); buildingParts.push(obj);
      obj.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        if (o.userData.kind === undefined) o.userData.kind = kind; // named glTF nodes keep 'unit' / 'floor'
        pickables.push(o);
      });
    },
    night(mat, night = 1, day = 0) { nightMats.push({ mat, day, night }); mat.emissiveIntensity = day + (night - day) * nightT; return mat; },
    animate(fn) { animated.push(fn); },
    model: {
      root,
      pickables,
      ground,
      update(dt) { for (const f of animated) f(dt); },
      setNight(t) { nightT = t; for (const n of nightMats) n.mat.emissiveIntensity = n.day + (n.night - n.day) * t; },
      setStructureMode,
      attachSurroundings(data: CityData) {
        if (surroundings) return surroundings;
        const site0 = (data as CityData & { site?: CityData['siban'] }).site ?? data.siban;
        const sur = buildSurroundings(data, { carCount: opts.carCount ?? 140, carRadius: opts.carRadius ?? 2200 });
        // the city data is true-north aligned; the model is plan-aligned → turn by the plot angle
        sur.group.rotation.y = site0.angle;
        sur.group.updateMatrixWorld(true);
        root.add(sur.group); site.add(sur.group);
        for (const n of sur.nightMats) base.night(n.mat, n.night, n.day);
        animated.push((dt) => sur.update(dt));
        const labels = sur.labels.map((l) => ({ ...l, pos: l.pos.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), site0.angle) }));
        surroundings = { ...sur, labels };
        return surroundings;
      },
    },
  };
  return base;
}
