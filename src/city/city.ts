import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from '../scene/textures';
import { MASSES, GROUND_H, PODIUM_H, ROOF_Y, REFUGE_FLOORS, floorBase } from '../data/layout';

// ---------------------------------------------------------------------------
// GIFT City 3D map. Real footprints / roads / river / metro from OpenStreetMap
// (see scripts/build_giftcity.py), plus named "dummy" landmark buildings from the
// Siban brochure map. Siban is modelled in detail on its actual plot.
// Coordinates: metres, origin = centre of Siban's plot, x = east, z = south.
// ---------------------------------------------------------------------------

type XZ = [number, number];
export interface CityData {
  attribution: string;
  origin: { lat: number; lon: number };
  siban: { center: XZ; angle: number; plot: XZ[] };
  buildings: { p: XZ[]; h: number; k: string; n?: string; dummy?: 1; src?: string }[];
  roads: { p: XZ[]; w: number; c: string; n?: string }[];
  water: XZ[][];
  green: XZ[][];
  plazas: XZ[][];
  rail: { p: XZ[]; k: string }[];
  labels: { n: string; x: number; z: number; k: string }[];
  gates: { n: string; x: number; z: number }[];
}

export interface BuildingInfo {
  name: string;
  height: number;
  kind: string;
  approx: boolean;
  siban?: boolean;
}

export type CityPreset = 'siban' | 'overview' | 'tapas' | 'cbd' | 'river' | 'eastgate';

export interface CityHooks {
  onHover?: (info: BuildingInfo | null) => void;
  onSelect?: (info: BuildingInfo | null) => void;
  onSiban?: () => void;
  onLabels?: (on: boolean) => void;
  onHelp?: () => void;
  onFocusChange?: (focused: boolean) => void;
  onSpace?: (held: boolean) => void;
  onTimeOfDay?: (mode: 'day' | 'dusk') => void;
}

const KIND_LABEL: Record<string, string> = {
  office: 'Office / commercial', res: 'Residential', edu: 'Education', hotel: 'Hotel', hospital: 'Hospital',
  retail: 'Retail', utility: 'Utility', civic: 'Civic', other: 'Building',
};
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function createCityMap(container: HTMLElement, data: CityData, hooks: CityHooks = {}) {
  // ---------- renderer / scene ----------
  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'city-canvas';
  container.appendChild(canvasWrap);
  const labelLayer = document.createElement('div');
  labelLayer.className = 'city-labels';
  container.appendChild(labelLayer);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasWrap.appendChild(renderer.domElement);
  T.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 2, 30000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 60;
  controls.maxDistance = 6500;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sky = new Sky();
  sky.scale.setScalar(25000);
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xe4eef7, 0x7a6b52, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e6, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = -1500; sc.right = 1500; sc.top = 1500; sc.bottom = -1500; sc.near = 100; sc.far = 6000;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 1.5;
  scene.add(sun, sun.target);
  sun.target.position.set(-600, 0, 0);
  scene.fog = new THREE.Fog(0xd6dde2, 3500, 14000);

  const disposables: { dispose(): void }[] = [];
  const track = <M extends { dispose(): void }>(m: M) => { disposables.push(m); return m; };
  const nightMats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];

  // ---------- helpers ----------
  const shapeOf = (pts: XZ[]) => {
    const s = new THREE.Shape();
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
    return s;
  };
  function flatMesh(polys: XZ[][], mat: THREE.Material, y: number) {
    const geos: THREE.BufferGeometry[] = [];
    for (const p of polys) {
      if (p.length < 3) continue;
      const g = new THREE.ShapeGeometry(shapeOf(p));
      g.rotateX(-Math.PI / 2);
      g.deleteAttribute('uv');
      geos.push(g);
    }
    if (!geos.length) return null;
    const merged = track(mergeGeometries(geos)!);
    geos.forEach((g) => g.dispose());
    const m = new THREE.Mesh(merged, mat);
    m.position.y = y;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // ---------- ground, water, green ----------
  const groundTex = T.grassTexture();
  groundTex.repeat.set(260, 260);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), track(new THREE.MeshStandardMaterial({ map: groundTex, color: 0xd9d0ad, roughness: 1 })));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const waterMat = track(new THREE.MeshStandardMaterial({ color: 0x4f9cc0, roughness: 0.45, metalness: 0, envMapIntensity: 0.4, emissive: 0x0b3b52, emissiveIntensity: 0.25 }));
  flatMesh(data.water, waterMat, 0.25);
  flatMesh(data.green, track(new THREE.MeshStandardMaterial({ color: 0x86ad63, roughness: 1 })), 0.3);
  flatMesh(data.plazas, track(new THREE.MeshStandardMaterial({ color: 0xd9d3c6, roughness: 1 })), 0.2);

  // ---------- roads ----------
  function ribbon(pts: XZ[], w: number, pos: number[], idx: number[]) {
    if (pts.length < 2) return;
    const base = pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz) || 1;
      dx /= L; dz /= L;
      let nx = -dz, nz = dx;
      // miter correction at joints
      let scale = 1;
      if (i > 0 && i < pts.length - 1) {
        const d1x = p[0] - pts[i - 1][0], d1z = p[1] - pts[i - 1][1];
        const l1 = Math.hypot(d1x, d1z) || 1;
        const cos = (-d1z / l1) * nx + (d1x / l1) * nz;
        scale = Math.min(2.2, 1 / Math.max(0.45, cos));
      }
      nx *= (w / 2) * scale; nz *= (w / 2) * scale;
      pos.push(p[0] + nx, 0, p[1] + nz, p[0] - nx, 0, p[1] - nz);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const k = base + i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  function roadMesh(filter: (c: string) => boolean, color: number, y: number, widthScale = 1) {
    const pos: number[] = [], idx: number[] = [];
    for (const r of data.roads) if (filter(r.c)) ribbon(r.p, r.w * widthScale, pos, idx);
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, track(new THREE.MeshStandardMaterial({ color, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 })));
    m.position.y = y;
    m.receiveShadow = true;
    scene.add(m);
  }
  const MAJOR = (c: string) => ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(c);
  roadMesh((c) => !MAJOR(c), 0x9a9b9c, 0.45);
  roadMesh(MAJOR, 0xbdb8ad, 0.55, 1.18); // kerb / footpath edge
  roadMesh(MAJOR, 0x4e5257, 0.62);
  roadMesh(MAJOR, 0xe8e2c8, 0.68, 0.025); // centre line

  // ---------- metro viaduct ----------
  {
    const pos: number[] = [], idx: number[] = [];
    const piers: THREE.Vector3[] = [];
    for (const r of data.rail) {
      ribbon(r.p, 8.5, pos, idx);
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < L; t += 32) piers.push(new THREE.Vector3(ax + ((bx - ax) * t) / L, 0, az + ((bz - az) * t) / L));
      }
    }
    if (pos.length) {
      const g = track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const deck = new THREE.Mesh(g, track(new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.9, side: THREE.DoubleSide })));
      deck.position.y = 10;
      deck.castShadow = true;
      scene.add(deck);
      const stripe = deck.clone();
      stripe.material = track(new THREE.MeshStandardMaterial({ color: 0x7b4fa8, roughness: 0.6, side: THREE.DoubleSide }));
      stripe.scale.set(1, 1, 1);
      stripe.position.y = 10.3;
      // thin stripe: reuse geometry but squash via a narrower ribbon
      const sp: number[] = [], si: number[] = [];
      for (const r of data.rail) ribbon(r.p, 2.2, sp, si);
      const sg = track(new THREE.BufferGeometry());
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      sg.setIndex(si);
      sg.computeVertexNormals();
      stripe.geometry = sg;
      scene.add(stripe);
      const pier = new THREE.InstancedMesh(track(new THREE.BoxGeometry(2.2, 10, 2.2)), track(new THREE.MeshStandardMaterial({ color: 0xbdb8ad, roughness: 0.9 })), piers.length);
      const o = new THREE.Object3D();
      piers.forEach((p, i) => { o.position.set(p.x, 5, p.z); o.updateMatrix(); pier.setMatrixAt(i, o.matrix); });
      pier.castShadow = true;
      scene.add(pier);
    }
  }

  // ---------- buildings (merged; per-vertex building id for picking) ----------
  const fac = T.cityFacadeTextures();
  fac.map.repeat.set(1 / T.CITY_TILE.w, 1 / T.CITY_TILE.h);
  fac.emissiveMap.repeat.set(1 / T.CITY_TILE.w, 1 / T.CITY_TILE.h);
  const wallMat = track(new THREE.MeshStandardMaterial({ map: fac.map, vertexColors: true, roughness: 0.7, metalness: 0.05, emissive: 0xffffff, emissiveMap: fac.emissiveMap, emissiveIntensity: 0, envMapIntensity: 0.5 }));
  nightMats.push({ mat: wallMat, day: 0, night: 0.9 });
  const roofMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, color: 0xd8d4cc }));

  const caps: THREE.BufferGeometry[] = [];
  const sides: THREE.BufferGeometry[] = [];
  const colNamed = new THREE.Color(0xdbe7f3), colPlain = new THREE.Color(0xffffff), colDummy = new THREE.Color(0xf6e6d4);
  const slice = (g: THREE.BufferGeometry, start: number, count: number, bid: number, col: THREE.Color) => {
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = g.getAttribute(name) as THREE.BufferAttribute;
      out.setAttribute(name, new THREE.Float32BufferAttribute((a.array as Float32Array).slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
    }
    const c = new Float32Array(count * 3);
    const id = new Float32Array(count);
    for (let i = 0; i < count; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; id[i] = bid; }
    out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    out.setAttribute('bid', new THREE.Float32BufferAttribute(id, 1));
    return out;
  };
  data.buildings.forEach((b, i) => {
    if (b.p.length < 3) return;
    const g = new THREE.ExtrudeGeometry(shapeOf(b.p), { depth: b.h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    const col = b.dummy ? colDummy : b.n ? colNamed : colPlain;
    for (const grp of g.groups) {
      const part = slice(g, grp.start, grp.count, i, col);
      (grp.materialIndex === 0 ? caps : sides).push(part);
    }
    g.dispose();
  });
  const capGeo = track(mergeGeometries(caps)!);
  const sideGeo = track(mergeGeometries(sides)!);
  caps.forEach((g) => g.dispose());
  sides.forEach((g) => g.dispose());
  const capMesh = new THREE.Mesh(capGeo, roofMat);
  const sideMesh = new THREE.Mesh(sideGeo, wallMat);
  for (const m of [capMesh, sideMesh]) { m.castShadow = true; m.receiveShadow = true; m.userData.buildings = true; scene.add(m); }

  // ---------- trees along major roads ----------
  {
    const pts: [number, number, number][] = [];
    let seed = 9;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const r of data.roads) {
      if (!MAJOR(r.c)) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        if (!L) continue;
        const nx = -(bz - az) / L, nz = (bx - ax) / L;
        for (let t = 8; t < L; t += 22) {
          const cx = ax + ((bx - ax) * t) / L, cz = az + ((bz - az) * t) / L;
          if (Math.hypot(cx, cz) > 3600) continue;
          for (const s of [-1, 1]) {
            const off = r.w / 2 + 4 + rnd() * 2;
            const x = cx + nx * off * s, z = cz + nz * off * s;
            if (Math.hypot(x, z) < 95) continue;
            pts.push([x, z, 0.7 + rnd() * 0.6]);
          }
        }
      }
    }
    const max = Math.min(pts.length, 6000);
    const trunk = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.25, 0.35, 1, 5)), track(new THREE.MeshStandardMaterial({ color: 0x5a4636 })), max);
    const crown = new THREE.InstancedMesh(track(new THREE.IcosahedronGeometry(1, 0)), track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true })), max);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < max; i++) {
      const [x, z, s] = pts[i];
      o.position.set(x, 2 * s, z); o.scale.set(s, 4 * s, s); o.rotation.set(0, 0, 0); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
      o.position.set(x, 5.2 * s, z); o.scale.set(3.4 * s, 3 * s, 3.4 * s); o.rotation.set(0, s * 7, 0); o.updateMatrix(); crown.setMatrixAt(i, o.matrix);
      c.setHSL(0.25 + (s % 0.07), 0.38, 0.3 + (s % 0.08)); crown.setColorAt(i, c);
    }
    crown.castShadow = true;
    scene.add(trunk, crown);
  }

  // ---------- gates ----------
  for (const gt of data.gates) {
    const mat = track(new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.6 }));
    for (const dx of [-9, 9]) {
      const p = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 12, 2.2)), mat);
      p.position.set(gt.x + dx, 6, gt.z); p.castShadow = true; scene.add(p);
    }
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(22, 2.4, 3)), mat);
    beam.position.set(gt.x, 12.6, gt.z); beam.castShadow = true; scene.add(beam);
  }

  // ---------- Siban: detailed model on its plot ----------
  const siban = new THREE.Group();
  const sibanPick: THREE.Object3D[] = [];
  {
    const L2 = GROUND_H + PODIUM_H;
    const CROWN = floorBase(34);
    const PARAPET = ROOF_Y + 2.6;
    const CX = 27, CZ = 72; // plan centre of the building envelope
    const f = T.facadeTextures();
    const facadeMat = track(new THREE.MeshStandardMaterial({ map: f.map, roughnessMap: f.roughnessMap, roughness: 0.85, emissive: 0xffffff, emissiveMap: f.emissiveMap, emissiveIntensity: 0.05 }));
    nightMats.push({ mat: facadeMat, day: 0.05, night: 1.1 });
    const cr = T.crownTextures();
    const crownMat = track(new THREE.MeshStandardMaterial({ map: cr.map, roughness: 0.6, emissive: 0xffffff, emissiveMap: cr.emissiveMap, emissiveIntensity: 0.05 }));
    nightMats.push({ mat: crownMat, day: 0.05, night: 1 });
    const cream = track(new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.8 }));
    const terracotta = track(new THREE.MeshStandardMaterial({ color: 0x9c4a2b, roughness: 0.7 }));
    const charcoal = track(new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.6 }));
    const glassBand = track(new THREE.MeshStandardMaterial({ color: 0x3b4a57, roughness: 0.2, metalness: 0.4, emissive: 0xffc98a, emissiveIntensity: 0.05 }));
    nightMats.push({ mat: glassBand, day: 0.05, night: 1.2 });

    const uvBox = (w: number, h: number, d: number, tw: number, th: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let fi = 0; fi < 6; fi++) for (let k = 0; k < 4; k++) {
        const idx = fi * 4 + k;
        uv.setXY(idx, (uv.getX(idx) * dims[fi][0]) / tw, (uv.getY(idx) * dims[fi][1]) / th);
      }
      return track(g);
    };
    const box = (x: number[], z: number[], y0: number, y1: number, mat: THREE.Material | THREE.Material[], geo?: THREE.BufferGeometry) => {
      const w = x[1] - x[0], d = z[1] - z[0], h = y1 - y0;
      const m = new THREE.Mesh(geo || track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set((x[0] + x[1]) / 2 - CX, (y0 + y1) / 2, (z[0] + z[1]) / 2 - CZ);
      m.castShadow = true; m.receiveShadow = true;
      siban.add(m); sibanPick.push(m);
      return m;
    };
    // podium: glazed retail ground floor + club level
    box([1.3, 52.8], [1.8, 142.3], 0, GROUND_H, glassBand);
    box([1.3, 52.8], [1.8, 142.3], GROUND_H, L2, cream);
    // podium deck: lawn + pool
    const lawn = track(new THREE.MeshStandardMaterial({ color: 0x6fa046, roughness: 1 }));
    const pool = track(new THREE.MeshStandardMaterial({ color: 0x3fb7c9, roughness: 0.1, emissive: 0x0c4f63, emissiveIntensity: 0.3 }));
    box([3, 33], [22, 61], L2, L2 + 0.15, lawn);
    box([8, 30], [86, 95], L2, L2 + 0.2, pool);
    box([3, 33], [100, 123], L2, L2 + 0.15, lawn);
    for (const ms of MASSES) {
      const w = ms.x[1] - ms.x[0], d = ms.y[1] - ms.y[0];
      box(ms.x, ms.y, L2, CROWN, [facadeMat, facadeMat, charcoal, charcoal, facadeMat, facadeMat], uvBox(w, CROWN - L2, d, T.FACADE_TILE.w, T.FACADE_TILE.h));
      box(ms.x, ms.y, CROWN, ROOF_Y, [crownMat, crownMat, charcoal, charcoal, crownMat, crownMat], uvBox(w, ROOF_Y - CROWN, d, 6, 6.3));
      box([ms.x[0] - 0.6, ms.x[1] + 0.6], [ms.y[0] - 0.6, ms.y[1] + 0.6], ROOF_Y, PARAPET, terracotta).scale.set(1, 1, 1);
      for (const rf of REFUGE_FLOORS) {
        const y = floorBase(rf);
        box([ms.x[0] - 0.35, ms.x[1] + 0.35], [ms.y[0] - 0.35, ms.y[1] + 0.35], y - 0.1, y + 0.7, cream);
      }
      box([ms.x[0] - 0.4, ms.x[1] + 0.4], [ms.y[0] - 0.4, ms.y[1] + 0.4], CROWN - 0.3, CROWN + 0.4, cream);
    }
    // rooftop gardens so the roof reads from the air
    for (const ms of MASSES) {
      const cx = (ms.x[0] + ms.x[1]) / 2, cz = (ms.y[0] + ms.y[1]) / 2;
      box([cx - 6, cx + 6], [cz - 4, cz + 4], PARAPET - 2.4, PARAPET - 2.2, lawn);
    }
    // the real Siban wordmark on the crown
    const logo = new THREE.TextureLoader().load('/img/logo-sign-white.png');
    logo.colorSpace = THREE.SRGBColorSpace;
    logo.anisotropy = renderer.capabilities.getMaxAnisotropy();
    track(logo);
    const logoMat = track(new THREE.MeshStandardMaterial({ map: logo, transparent: true, alphaTest: 0.25, emissive: 0xffffff, emissiveMap: logo, emissiveIntensity: 0.25, side: THREE.DoubleSide }));
    nightMats.push({ mat: logoMat, day: 0.25, night: 1.8 });
    const SW = 15, SH = SW * (502 / 1780);
    const sign = (px: number, pz: number, ry: number) => {
      const p = new THREE.Mesh(track(new THREE.PlaneGeometry(SW, SH)), logoMat);
      p.position.set(px - CX, ROOF_Y - 1.2, pz - CZ); p.rotation.y = ry; siban.add(p);
    };
    sign(27, 143.2, 0);
    sign(27, 0.9, Math.PI);
    sign(53.4, 72, Math.PI / 2);
    sign(0.2, 72, -Math.PI / 2);

    siban.rotation.y = -data.siban.angle;
    siban.position.set(data.siban.center[0], 0, data.siban.center[1]);
    sibanPick.forEach((m) => (m.userData.siban = true));
    scene.add(siban);
  }

  // Siban highlight: plot outline, pulsing ring, beacon
  const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x19c3f0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(track(new THREE.RingGeometry(96, 102, 96)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 1;
  scene.add(ring);
  {
    const pts = data.siban.plot.map(([x, z]) => new THREE.Vector3(x, 1.2, z));
    const line = new THREE.LineLoop(track(new THREE.BufferGeometry().setFromPoints(pts)), track(new THREE.LineBasicMaterial({ color: 0x19c3f0 })));
    scene.add(line);
  }
  const beamMat = track(new THREE.MeshBasicMaterial({ color: 0x5fdcff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
  const beam = new THREE.Mesh(track(new THREE.CylinderGeometry(4, 4, 420, 24, 1, true)), beamMat);
  beam.position.set(0, ROOF_Y + 210, 0);
  scene.add(beam);

  // ---------- labels ----------
  type Lab = { el: HTMLElement; pos: THREE.Vector3; kind: 'siban' | 'bldg' | 'area' | 'gate'; range: number };
  const labels: Lab[] = [];
  const addLabel = (html: string, cls: string, pos: THREE.Vector3, kind: Lab['kind'], range: number) => {
    const el = document.createElement('div');
    el.className = `city-label ${cls}`;
    el.innerHTML = html;
    labelLayer.appendChild(el);
    labels.push({ el, pos, kind, range });
    return el;
  };
  const sibanLabel = addLabel('<img src="/img/logo-sign-white.png" alt="siban" /><span>Plot 46 K &amp; L · DTA</span>', 'is-siban', new THREE.Vector3(0, PARAPET_Y() + 14, 0), 'siban', 1e9);
  sibanLabel.addEventListener('click', () => hooks.onSiban?.());
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  data.buildings.forEach((b) => {
    if (!b.n) return;
    let cx = 0, cz = 0;
    b.p.forEach(([x, z]) => { cx += x; cz += z; });
    cx /= b.p.length; cz /= b.p.length;
    addLabel(`${esc(b.n)}${b.dummy ? '<i>≈</i>' : ''}`, b.dummy ? 'is-approx' : '', new THREE.Vector3(cx, b.h + 6, cz), 'bldg', 700 + b.h * 14);
  });
  data.labels.forEach((l) => addLabel(esc(l.n), `is-area k-${l.k}`, new THREE.Vector3(l.x, 4, l.z), 'area', 5200));
  data.gates.forEach((g) => addLabel(esc(g.n), 'is-gate', new THREE.Vector3(g.x, 18, g.z), 'gate', 2600));
  function PARAPET_Y() { return ROOF_Y + 2.6; }

  let labelsOn = true;
  const tmp = new THREE.Vector3();
  function updateLabels() {
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    let shownBldg = 0;
    // nearest buildings first so the closest names win the budget
    const camPos = camera.position;
    const order = labels.map((l, i) => [i, l.pos.distanceToSquared(camPos)] as [number, number]).sort((a, b) => a[1] - b[1]);
    for (const [i, d2] of order) {
      const l = labels[i];
      const d = Math.sqrt(d2);
      let show = l.kind === 'siban' || (labelsOn && d < l.range);
      if (show && l.kind === 'bldg') { if (shownBldg >= 34) show = false; else shownBldg++; }
      if (!show) { l.el.style.display = 'none'; continue; }
      tmp.copy(l.pos).project(camera);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) { l.el.style.display = 'none'; continue; }
      l.el.style.display = '';
      l.el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px) translate(-50%, -100%)`;
      l.el.style.zIndex = String(10000 - Math.round(d / 10));
      l.el.style.opacity = l.kind === 'bldg' ? String(Math.max(0.35, Math.min(1, 1.4 - d / l.range))) : '';
    }
  }

  // ---------- time of day ----------
  const sunDir = new THREE.Vector3();
  let mode: 'day' | 'dusk' = 'day';
  function setTimeOfDay(m: 'day' | 'dusk') {
    mode = m;
    const dusk = m === 'dusk';
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - (dusk ? 7 : 50)), THREE.MathUtils.degToRad(dusk ? 255 : 210));
    const u = sky.material.uniforms;
    u.turbidity.value = dusk ? 8 : 3.5;
    u.rayleigh.value = dusk ? 3 : 1.1;
    u.mieCoefficient.value = dusk ? 0.012 : 0.004;
    u.mieDirectionalG.value = dusk ? 0.92 : 0.8;
    u.sunPosition.value.copy(sunDir);
    sun.position.copy(sunDir).multiplyScalar(3000).add(sun.target.position);
    sun.color.set(dusk ? 0xffb27a : 0xfff4e6);
    sun.intensity = dusk ? 1.3 : 3;
    hemi.intensity = dusk ? 0.6 : 1;
    scene.environmentIntensity = dusk ? 0.25 : 0.5;
    renderer.toneMappingExposure = dusk ? 0.95 : 0.62;
    (scene.fog as THREE.Fog).color.set(dusk ? 0x5c6a86 : 0xd6dde2);
    for (const n of nightMats) n.mat.emissiveIntensity = dusk ? n.night : n.day;
    beamMat.opacity = dusk ? 0.32 : 0.18;
    hooks.onTimeOfDay?.(m);
  }
  setTimeOfDay('day');

  // ---------- presets & flights ----------
  const centroidOf = (name: string): THREE.Vector3 | null => {
    const b = data.buildings.find((x) => x.n === name);
    if (!b) return null;
    let cx = 0, cz = 0;
    b.p.forEach(([x, z]) => { cx += x; cz += z; });
    return new THREE.Vector3(cx / b.p.length, 0, cz / b.p.length);
  };
  const labelPos = (name: string) => { const l = data.labels.find((x) => x.n === name); return l ? new THREE.Vector3(l.x, 0, l.z) : null; };
  const gatePos = (name: string) => { const g = data.gates.find((x) => x.n === name); return g ? new THREE.Vector3(g.x, 0, g.z) : null; };
  const PRESETS: Record<CityPreset, { target: THREE.Vector3; offset: THREE.Vector3 }> = {
    siban: { target: new THREE.Vector3(0, 45, 0), offset: new THREE.Vector3(-230, 170, 300) },
    overview: { target: new THREE.Vector3(-1000, 0, 120), offset: new THREE.Vector3(-300, 2500, 2700) },
    tapas: { target: labelPos('Tapas Udhyan') || new THREE.Vector3(-700, 0, 120), offset: new THREE.Vector3(380, 420, 560) },
    cbd: { target: centroidOf('GIFT One') || new THREE.Vector3(-1800, 0, -200), offset: new THREE.Vector3(-380, 360, 520) },
    river: { target: labelPos('Sabarmati River') || new THREE.Vector3(-2800, 0, 800), offset: new THREE.Vector3(900, 650, 600) },
    eastgate: { target: gatePos('East Gate') || new THREE.Vector3(300, 0, 150), offset: new THREE.Vector3(-260, 190, 300) },
  };
  let anim: { t: number; dur: number; p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3 } | null = null;
  function flyTo(pos: THREE.Vector3, target: THREE.Vector3, dur = 1.8) {
    anim = { t: 0, dur, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone() };
  }
  let current: CityPreset = 'siban';
  function goto(p: CityPreset, dur = 1.8) {
    const pr = PRESETS[p];
    current = p;
    flyTo(pr.target.clone().add(pr.offset), pr.target, dur);
  }
  const start = PRESETS.siban;
  camera.position.copy(start.target).add(new THREE.Vector3(-900, 900, 1300));
  controls.target.copy(start.target);
  controls.update();
  goto('siban', 2.6);

  // ---------- picking ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(cx: number, cy: number): BuildingInfo | null {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...sibanPick, sideMesh, capMesh], false)[0];
    if (!hit) return null;
    if (hit.object.userData.siban) return { name: 'Siban', height: Math.round(ROOF_Y), kind: 'Mixed-use · 5 blocks · G+35', approx: false, siban: true };
    const bidAttr = (hit.object as THREE.Mesh).geometry.getAttribute('bid');
    if (!bidAttr || !hit.face) return null;
    const b = data.buildings[Math.round(bidAttr.getX(hit.face.a))];
    if (!b) return null;
    return { name: b.n || 'Building', height: Math.round(b.h), kind: KIND_LABEL[b.k] || 'Building', approx: !!b.dummy || !b.n };
  }

  // ---------- pointer & keyboard ----------
  const dom = renderer.domElement;
  container.tabIndex = 0;
  let down: { x: number; y: number } | null = null;
  let pendingHover: PointerEvent | null = null;
  const keys = new Set<string>();
  let space = { held: false, t: 0, dragged: false };

  const setSpace = (held: boolean) => {
    space.held = held;
    controls.mouseButtons.LEFT = held ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    container.classList.toggle('space-pan', held);
    hooks.onSpace?.(held);
  };
  const interrupt = () => { anim = null; };

  const onPointerDown = (e: PointerEvent) => { container.focus({ preventScroll: true }); down = { x: e.clientX, y: e.clientY }; interrupt(); };
  const onPointerMove = (e: PointerEvent) => {
    pendingHover = e;
    if (down && space.held && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 3) space.dragged = true;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6 || space.held) return;
    const info = pick(e.clientX, e.clientY);
    if (info?.siban) { hooks.onSelect?.(info); return; }
    hooks.onSelect?.(info);
  };
  const onLeave = () => { pendingHover = null; hooks.onHover?.(null); };
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointerleave', onLeave);
  dom.addEventListener('wheel', interrupt, { passive: true });

  const PRESET_KEYS: Record<string, CityPreset> = { Digit1: 'siban', Digit2: 'tapas', Digit3: 'cbd', Digit4: 'river', Digit5: 'eastgate', Digit0: 'overview' };
  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyZ', 'KeyX', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'ShiftLeft', 'ShiftRight']);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) { space = { held: true, t: performance.now(), dragged: false }; setSpace(true); }
      return;
    }
    if (MOVE_CODES.has(e.code)) { e.preventDefault(); keys.add(e.code); interrupt(); return; }
    if (PRESET_KEYS[e.code]) { e.preventDefault(); goto(PRESET_KEYS[e.code]); return; }
    if (e.code === 'KeyL') { e.preventDefault(); setLabels(!labelsOn); return; }
    if (e.code === 'KeyN') { e.preventDefault(); setTimeOfDay(mode === 'day' ? 'dusk' : 'day'); return; }
    if (e.code === 'KeyH' || e.code === 'Slash') { e.preventDefault(); hooks.onHelp?.(); return; }
    if (e.code === 'Enter' && current === 'siban') { e.preventDefault(); hooks.onSiban?.(); return; }
    if (e.code === 'Escape') { container.blur(); }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      e.preventDefault();
      const quick = performance.now() - space.t < 280 && !space.dragged;
      setSpace(false);
      // a quick tap on Space toggles between Siban and the whole-city overview
      if (quick) goto(current === 'siban' ? 'overview' : 'siban');
      return;
    }
    keys.delete(e.code);
  };
  const onFocus = () => { container.classList.add('focused'); hooks.onFocusChange?.(true); };
  const onBlur = () => { keys.clear(); if (space.held) setSpace(false); container.classList.remove('focused'); hooks.onFocusChange?.(false); };
  container.addEventListener('keydown', onKeyDown);
  container.addEventListener('keyup', onKeyUp);
  container.addEventListener('focus', onFocus);
  container.addEventListener('blur', onBlur);

  function setLabels(on: boolean) { labelsOn = on; hooks.onLabels?.(on); }

  const sph = new THREE.Spherical();
  const off = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  function keyboardMove(dt: number) {
    if (!keys.size) return;
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.6 : 1;
    off.copy(camera.position).sub(controls.target);
    const dist = off.length();
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, camera.up).normalize();
    const step = Math.max(30, dist) * 0.9 * dt * fast;
    const mv = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) mv.addScaledVector(fwd, step);
    if (keys.has('KeyS') || keys.has('ArrowDown')) mv.addScaledVector(fwd, -step);
    if (keys.has('KeyD') || keys.has('ArrowRight')) mv.addScaledVector(right, step);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mv.addScaledVector(right, -step);
    controls.target.add(mv);
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -5000, 3500);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -4000, 4000);
    sph.setFromVector3(off);
    if (keys.has('KeyQ')) sph.theta += 1.3 * dt * fast;
    if (keys.has('KeyE')) sph.theta -= 1.3 * dt * fast;
    if (keys.has('KeyR')) sph.phi -= 0.8 * dt;
    if (keys.has('KeyF')) sph.phi += 0.8 * dt;
    const zIn = keys.has('KeyZ') || keys.has('Equal') || keys.has('NumpadAdd');
    const zOut = keys.has('KeyX') || keys.has('Minus') || keys.has('NumpadSubtract');
    if (zIn) sph.radius *= 1 - 1.4 * dt * fast;
    if (zOut) sph.radius *= 1 + 1.4 * dt * fast;
    sph.phi = THREE.MathUtils.clamp(sph.phi, 0.12, controls.maxPolarAngle);
    sph.radius = THREE.MathUtils.clamp(sph.radius, controls.minDistance, controls.maxDistance);
    off.setFromSpherical(sph);
    camera.position.copy(controls.target).add(off);
  }

  // ---------- resize / loop ----------
  function resize() {
    const w = container.clientWidth, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? Math.min(65, 32 / camera.aspect) : 40;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();
  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 });
  io.observe(container);

  const clock = new THREE.Clock();
  let disposed = false, raf = 0, pulse = 0;
  function loop() {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible) return;
    if (anim) {
      anim.t += dt / anim.dur;
      const k = ease(Math.min(anim.t, 1));
      camera.position.lerpVectors(anim.p0, anim.p1, k);
      controls.target.lerpVectors(anim.t0, anim.t1, k);
      if (anim.t >= 1) anim = null;
    }
    keyboardMove(dt);
    controls.update();
    if (pendingHover && !down) {
      const e = pendingHover; pendingHover = null;
      const info = pick(e.clientX, e.clientY);
      dom.style.cursor = space.held ? 'grab' : info ? 'pointer' : '';
      hooks.onHover?.(info);
    }
    pulse += dt;
    const s = 1 + (Math.sin(pulse * 2.2) + 1) * 0.06;
    ring.scale.set(s, s, 1);
    ringMat.opacity = 0.35 + (Math.sin(pulse * 2.2) + 1) * 0.15;
    updateLabels();
    renderer.render(scene, camera);
  }
  loop();

  return {
    goto,
    setTimeOfDay,
    setLabels,
    get mode() { return mode; },
    get labels() { return labelsOn; },
    focus() { container.focus({ preventScroll: true }); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onLeave);
      container.removeEventListener('keydown', onKeyDown);
      container.removeEventListener('keyup', onKeyUp);
      container.removeEventListener('focus', onFocus);
      container.removeEventListener('blur', onBlur);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      pmrem.dispose();
      try { renderer.dispose(); renderer.forceContextLoss(); } catch { /* noop */ }
      canvasWrap.remove();
      labelLayer.remove();
    },
    _debug: { camera, controls, renderer, scene, finish() { if (anim) { camera.position.copy(anim.p1); controls.target.copy(anim.t1); anim = null; } controls.update(); updateLabels(); renderer.render(scene, camera); } },
  };
}

export type CityMap = ReturnType<typeof createCityMap>;
