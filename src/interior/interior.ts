import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { UnitType } from '../data/types';

// ---------------------------------------------------------------------------
// Dollhouse view of one home, built from its brochure plan.
//
// scripts/trace_plans.py traces each unit plan drawing into walls, windows,
// balcony rails, floor patches and furniture footprints (in metres, with the
// drawing's scale fitted to the room sizes in its legend). Here those become
// 3D: the plan drawing itself is laid on the floor, the walls rise from where
// the drawing has them, and furniture blocks sit where the drawing shows it.
// Room sizes and positions therefore match the brochure plan.
// ---------------------------------------------------------------------------

type Rect = [number, number, number, number]; // x0, z0, x1, z1 (metres; x = east, z = south)
type Furn = [number, number, number, number, number, string, string]; // rect, height, kind, wall side

interface Level {
  name: string;
  img: { ox: number; oy: number; s: number; w: number; h: number };
  bbox: Rect;
  walls: Rect[];
  windows: Rect[];
  doors: Rect[];
  rails: Rect[];
  floors: Rect[];
  furniture: Furn[];
}
interface PlanData { id: string; scale: number; levels: Level[] }

export type LevelView = 'all' | number;

export interface InteriorApi {
  /** Resolves with the level names once the plan has loaded. */
  ready: Promise<string[]>;
  setLevel(v: LevelView): void;
  reset(): void;
  resize(): void;
  dispose(): void;
}

const WALL_H = 2.75;
const SLAB = 0.2;
const SILL = 0.8;
const HEAD = 2.2;
const SIDE_GAP = 2.4; // gap between the two penthouse levels shown side by side

export function createInterior(container: HTMLElement, type: UnitType): InteriorApi {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe6eaee);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.08;
  orbit.maxPolarAngle = Math.PI * 0.47;
  orbit.minDistance = 2.5;
  orbit.maxDistance = 70;
  orbit.screenSpacePanning = true;

  // ---- materials ----
  const std = (color: number, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const M = {
    wall: std(0xf4f1ec, 0.92),
    cap: std(0x6c6763, 0.9),
    slab: std(0xcfc9bf, 0.95),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc6d8, roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
    frame: std(0x3d4248, 0.4, { metalness: 0.6 }),
    woodDark: std(0x7a5236, 0.6),
    wood: std(0xc49a6c, 0.6),
    woodLight: std(0xe2cfb3, 0.7),
    sheet: std(0xfbfaf7, 0.8),
    duvet: std(0x9fb4c8, 0.9),
    fabric: std(0xb9ad9c, 0.95),
    fabricDark: std(0x8a96a3, 0.95),
    white: std(0xf7f7f5, 0.35),
    stone: std(0x6f7479, 0.3, { metalness: 0.1 }),
    green: std(0x5b8a43, 0.95),
    pot: std(0xb9774f, 0.8),
  };
  type MatKey = keyof typeof M;
  const allMats: THREE.Material[] = Object.values(M);

  const world = new THREE.Group();
  scene.add(world);

  // ---- lights ----
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b8, 1.15));
  const sun = new THREE.DirectionalLight(0xfff3e2, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -SLAB - 0.002;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- labels (penthouse levels) ----
  const labelLayer = document.createElement('div');
  labelLayer.className = 'interior-labels';
  container.appendChild(labelLayer);
  const labels: { el: HTMLElement; pos: THREE.Vector3; group: THREE.Group }[] = [];

  // ---- geometry helpers ----
  const buckets = new Map<MatKey, THREE.BufferGeometry[]>();
  const put = (k: MatKey, g: THREE.BufferGeometry) => {
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(g);
  };
  const boxAt = (k: MatKey, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => {
    const w = Math.max(0.01, x1 - x0), d = Math.max(0.01, z1 - z0), h = Math.max(0.01, y1 - y0);
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    put(k, g);
  };
  const cylAt = (k: MatKey, x: number, z: number, r: number, y0: number, y1: number) => {
    const g = new THREE.CylinderGeometry(r, r * 0.92, y1 - y0, 14);
    g.translate(x, (y0 + y1) / 2, z);
    put(k, g);
  };
  const flush = (group: THREE.Group) => {
    for (const [k, geos] of buckets) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, M[k]);
      mesh.castShadow = k !== 'glass';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    buckets.clear();
  };

  /** A thin panel running along the long axis of a rect. */
  const along = (r: Rect, thick: number) => {
    const [x0, z0, x1, z1] = r;
    const horiz = x1 - x0 >= z1 - z0;
    const cz = (z0 + z1) / 2, cx = (x0 + x1) / 2;
    return horiz ? ([x0, cz - thick / 2, x1, cz + thick / 2] as Rect) : ([cx - thick / 2, z0, cx + thick / 2, z1] as Rect);
  };
  const len = (r: Rect) => Math.max(r[2] - r[0], r[3] - r[1]);

  function buildLevel(L: Level, tex: THREE.Texture): THREE.Group {
    const g = new THREE.Group();
    const { ox, oy, s, w, h } = L.img;

    // floor: the brochure drawing itself, UV-mapped patch by patch
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const [x0, z0, x1, z1] of L.floors) {
      const b = pos.length / 3;
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) {
        pos.push(x, 0, z);
        uv.push((x * s + ox) / w, 1 - (z * s + oy) / h);
      }
      idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
      boxAt('slab', x0, z0, x1, z1, -SLAB, -0.004);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    fg.setIndex(idx);
    fg.computeVertexNormals();
    const floorMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 });
    allMats.push(floorMat);
    const floor = new THREE.Mesh(fg, floorMat);
    floor.receiveShadow = true;
    g.add(floor);

    // walls with a dark cut line on top, like the drawing
    for (const r of L.walls) {
      boxAt('wall', r[0], r[1], r[2], r[3], 0, WALL_H);
      boxAt('cap', r[0], r[1], r[2], r[3], WALL_H, WALL_H + 0.012);
    }
    // windows: wall below the sill and above the head, glass between
    for (const r0 of L.windows) {
      if (len(r0) < 0.45) continue;
      const [x0, z0, x1, z1] = r0;
      boxAt('wall', x0, z0, x1, z1, 0, SILL);
      boxAt('wall', x0, z0, x1, z1, HEAD, WALL_H);
      boxAt('cap', x0, z0, x1, z1, WALL_H, WALL_H + 0.012);
      const p = along(r0, 0.03);
      boxAt('glass', p[0], p[1], p[2], p[3], SILL, HEAD);
      const f = along(r0, 0.06);
      boxAt('frame', f[0], f[1], f[2], f[3], SILL, SILL + 0.04);
      boxAt('frame', f[0], f[1], f[2], f[3], HEAD - 0.04, HEAD);
    }
    // entrance: lintel only
    for (const r of L.doors) {
      if (len(r) < 0.45) continue;
      boxAt('wall', r[0], r[1], r[2], r[3], 2.15, WALL_H);
      boxAt('cap', r[0], r[1], r[2], r[3], WALL_H, WALL_H + 0.012);
    }
    // balcony / terrace railings
    for (const r of L.rails) {
      if (len(r) < 0.3) continue;
      const p = along(r, 0.025);
      boxAt('glass', p[0], p[1], p[2], p[3], 0, 1.05);
      const t = along(r, 0.05);
      boxAt('frame', t[0], t[1], t[2], t[3], 1.05, 1.1);
    }
    for (const f of L.furniture) furnish(f);
    flush(g);
    return g;
  }

  function furnish([x0r, z0r, x1r, z1r, , kind, side]: Furn) {
    const i = 0.015;
    const x0 = x0r + i, z0 = z0r + i, x1 = x1r - i, z1 = z1r - i;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (w < 0.08 || d < 0.08) return;
    switch (kind) {
      case 'bed': {
        boxAt('woodDark', x0, z0, x1, z1, 0, 0.26);
        boxAt('sheet', x0 + 0.03, z0 + 0.03, x1 - 0.03, z1 - 0.03, 0.26, 0.5);
        // headboard on the wall side; pillows next to it; duvet over the rest
        const head = side || (d > w ? 'n' : 'w');
        const hb = 0.08, pl = 0.75;
        const pw = Math.min(0.62, ((head === 'n' || head === 's' ? w : d) - 0.2) / 2);
        if (head === 'n') {
          boxAt('fabricDark', x0, z0, x1, z0 + hb, 0, 1.05);
          boxAt('duvet', x0 + 0.02, z0 + pl, x1 - 0.02, z1 - 0.02, 0.5, 0.54);
          for (const sg of [-1, 1]) boxAt('sheet', cx + sg * 0.04 + (sg < 0 ? -pw : 0), z0 + 0.14, cx + sg * 0.04 + (sg < 0 ? 0 : pw), z0 + 0.48, 0.5, 0.63);
        } else if (head === 's') {
          boxAt('fabricDark', x0, z1 - hb, x1, z1, 0, 1.05);
          boxAt('duvet', x0 + 0.02, z0 + 0.02, x1 - 0.02, z1 - pl, 0.5, 0.54);
          for (const sg of [-1, 1]) boxAt('sheet', cx + sg * 0.04 + (sg < 0 ? -pw : 0), z1 - 0.48, cx + sg * 0.04 + (sg < 0 ? 0 : pw), z1 - 0.14, 0.5, 0.63);
        } else if (head === 'w') {
          boxAt('fabricDark', x0, z0, x0 + hb, z1, 0, 1.05);
          boxAt('duvet', x0 + pl, z0 + 0.02, x1 - 0.02, z1 - 0.02, 0.5, 0.54);
          for (const sg of [-1, 1]) boxAt('sheet', x0 + 0.14, cz + sg * 0.04 + (sg < 0 ? -pw : 0), x0 + 0.48, cz + sg * 0.04 + (sg < 0 ? 0 : pw), 0.5, 0.63);
        } else {
          boxAt('fabricDark', x1 - hb, z0, x1, z1, 0, 1.05);
          boxAt('duvet', x0 + 0.02, z0 + 0.02, x1 - pl, z1 - 0.02, 0.5, 0.54);
          for (const sg of [-1, 1]) boxAt('sheet', x1 - 0.48, cz + sg * 0.04 + (sg < 0 ? -pw : 0), x1 - 0.14, cz + sg * 0.04 + (sg < 0 ? 0 : pw), 0.5, 0.63);
        }
        break;
      }
      case 'wardrobe':
        boxAt('woodLight', x0, z0, x1, z1, 0, 2.15);
        break;
      case 'sofa': {
        boxAt('fabric', x0, z0, x1, z1, 0, 0.42);
        const t = 0.22;
        if (side === 'n') boxAt('fabric', x0, z0, x1, z0 + t, 0.42, 0.82);
        else if (side === 's') boxAt('fabric', x0, z1 - t, x1, z1, 0.42, 0.82);
        else if (side === 'w') boxAt('fabric', x0, z0, x0 + t, z1, 0.42, 0.82);
        else if (side === 'e') boxAt('fabric', x1 - t, z0, x1, z1, 0.42, 0.82);
        break;
      }
      case 'counter':
        boxAt('white', x0, z0, x1, z1, 0, 0.86);
        boxAt('stone', x0 - 0.01, z0 - 0.01, x1 + 0.01, z1 + 0.01, 0.86, 0.9);
        break;
      case 'table':
        boxAt('wood', x0, z0, x1, z1, 0.72, 0.76);
        boxAt('woodDark', cx - 0.06, cz - 0.06, cx + 0.06, cz + 0.06, 0, 0.72);
        break;
      case 'desk':
        boxAt('wood', x0, z0, x1, z1, 0.72, 0.76);
        boxAt('woodDark', x0, z0, x0 + 0.05, z1, 0, 0.72);
        boxAt('woodDark', x1 - 0.05, z0, x1, z1, 0, 0.72);
        break;
      case 'chair':
        boxAt('fabricDark', x0, z0, x1, z1, 0, 0.46);
        break;
      case 'console':
        boxAt('woodDark', x0, z0, x1, z1, 0, 0.6);
        break;
      case 'side':
        boxAt('wood', x0, z0, x1, z1, 0, 0.5);
        break;
      case 'sanitary':
        if (w * d < 0.3) boxAt('white', x0, z0, x1, z1, 0, 0.42);
        else boxAt('white', x0, z0, x1, z1, 0, 0.82);
        break;
      case 'plant': {
        const r = Math.min(w, d) / 2;
        cylAt('pot', cx, cz, r * 0.7, 0, 0.35);
        cylAt('green', cx, cz, r, 0.35, 0.75);
        break;
      }
      case 'lounger':
        boxAt('fabric', x0, z0, x1, z1, 0, 0.4);
        break;
      default:
        boxAt('woodLight', x0, z0, x1, z1, 0, 0.6);
    }
  }

  // ---- load the traced plan + the drawing ----
  let groups: THREE.Group[] = [];
  let data: PlanData | null = null;
  let view: LevelView = 'all';
  let disposed = false;
  const tex = new THREE.TextureLoader().load(type.plan);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const ready = fetch(`/data/plans/${type.id}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`plan ${type.id}: ${r.status}`);
      return r.json() as Promise<PlanData>;
    })
    .then((d) => {
      if (disposed) return [];
      data = d;
      groups = d.levels.map((L) => {
        const grp = buildLevel(L, tex);
        world.add(grp);
        return grp;
      });
      if (d.levels.length > 1) {
        d.levels.forEach((L, i) => {
          const el = document.createElement('div');
          el.className = 'interior-level-label';
          el.textContent = L.name;
          labelLayer.appendChild(el);
          labels.push({ el, pos: new THREE.Vector3((L.bbox[0] + L.bbox[2]) / 2, WALL_H + 0.6, L.bbox[1] - 0.3), group: groups[i] });
        });
      }
      applyView(true);
      return d.levels.map((L) => L.name);
    });

  function applyView(frame: boolean) {
    if (!data) return;
    const L = data.levels;
    groups.forEach((g, i) => {
      g.visible = view === 'all' || view === i;
      g.position.set(0, 0, 0);
    });
    if (view === 'all' && L.length > 1) {
      // lay the upper level beside the lower one, like the brochure page
      // (below it on portrait screens)
      if (portrait) groups[1].position.z = L[0].bbox[3] - L[1].bbox[1] + SIDE_GAP;
      else groups[1].position.x = L[0].bbox[2] - L[1].bbox[0] + SIDE_GAP;
    }
    if (frame) frameView();
  }

  function visibleBox() {
    const box = new THREE.Box3();
    groups.forEach((g) => { if (g.visible) box.expandByObject(g); });
    if (box.isEmpty()) box.set(new THREE.Vector3(-4, 0, -4), new THREE.Vector3(4, 3, 4));
    return box;
  }

  function frameView() {
    const box = visibleBox();
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    c.y = 0.6;
    const span = Math.max(size.x, size.z);
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const fitH = (size.z / 2) / Math.tan(fov / 2);
    const fitW = (Math.max(size.x, size.z * 0.6) / 2) / (Math.tan(fov / 2) * camera.aspect);
    const dist = Math.max(fitH, fitW) * 1.28 + 1.5;
    const dir = new THREE.Vector3(0.32, 1.9, 0.8).normalize();
    camera.position.copy(c).addScaledVector(dir, dist);
    orbit.target.copy(c);
    orbit.maxDistance = Math.max(40, dist * 2.5);
    orbit.update();
    // shadow camera around the visible model
    const r = span * 0.75 + 2;
    sun.position.set(c.x - r * 0.55, 14, c.z + r * 0.35);
    sun.target.position.copy(c);
    const sc = sun.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 60;
    sc.updateProjectionMatrix();
  }

  let portrait = false;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const p = camera.aspect < 0.9;
    if (p !== portrait) {
      portrait = p;
      applyView(true);
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();
  camera.position.set(6, 10, 12);
  orbit.update();

  const v = new THREE.Vector3();
  let raf = 0;
  function loop() {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    orbit.update();
    renderer.render(scene, camera);
    if (labels.length) {
      const w = container.clientWidth, h = container.clientHeight;
      for (const l of labels) {
        if (!l.group.visible) { l.el.style.display = 'none'; continue; }
        v.copy(l.pos).add(l.group.position).project(camera);
        const off = v.z > 1;
        l.el.style.display = off ? 'none' : '';
        l.el.style.transform = `translate(-50%, -100%) translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
      }
    }
  }
  loop();

  return {
    ready,
    resize,
    setLevel(next) {
      view = next;
      applyView(true);
    },
    reset() { frameView(); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      orbit.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
      allMats.forEach((m) => m.dispose());
      tex.dispose();
      pmrem.dispose();
      try { renderer.dispose(); renderer.forceContextLoss?.(); } catch { /* noop */ }
      renderer.domElement.remove();
      labelLayer.remove();
    },
  };
}
