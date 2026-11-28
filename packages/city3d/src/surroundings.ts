import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures';

// Real GIFT City surroundings (OpenStreetMap + brochure landmarks), shared by the
// GIFT City map and the Siban explorer. Built in the data's frame: metres, origin at
// the centre of Siban's plot, x = east, z = south. Siban itself is NOT included.

type XZ = [number, number];
export interface CityData {
  attribution: string;
  origin: { lat: number; lon: number };
  siban: { center: XZ; angle: number; plot: XZ[] };
  buildings: { p: XZ[]; h: number; k: string; n?: string; dummy?: 1; estate?: 1; src?: string }[];
  roads: { p: XZ[]; w: number; c: string; n?: string }[];
  water: XZ[][];
  green: XZ[][];
  plazas: XZ[][];
  rail: { p: XZ[]; k: string }[];
  labels: { n: string; x: number; z: number; k: string }[];
  /** a = road heading (rad, atan2(dz, dx)), w = span across the road in metres */
  gates: { n: string; x: number; z: number; a?: number; w?: number }[];
}

export interface SurroundLabel {
  name: string;
  pos: THREE.Vector3;
  kind: 'bldg' | 'area' | 'gate';
  sub?: string;
  range: number;
  approx?: boolean;
}

export interface SurroundOptions {
  treeRadius?: number;
  carCount?: number;
  carRadius?: number;
}

export const MAJOR_ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
const isMajor = (c: string) => MAJOR_ROADS.includes(c);

export function buildSurroundings(data: CityData, opts: SurroundOptions = {}) {
  const group = new THREE.Group();
  group.name = 'surroundings';
  const disposables: { dispose(): void }[] = [];
  const track = <M extends { dispose(): void }>(m: M) => { disposables.push(m); return m; };
  const nightMats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];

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
    group.add(m);
    return m;
  }

  // ---------- water, green, plazas ----------
  flatMesh(data.water, track(new THREE.MeshStandardMaterial({ color: 0x4f9cc0, roughness: 0.45, metalness: 0, envMapIntensity: 0.4, emissive: 0x0b3b52, emissiveIntensity: 0.25 })), 0.25);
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
  function ribbonMesh(lines: { p: XZ[]; w: number }[], mat: THREE.Material, y: number) {
    const pos: number[] = [], idx: number[] = [];
    for (const l of lines) ribbon(l.p, l.w, pos, idx);
    if (!pos.length) return null;
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.y = y;
    m.receiveShadow = true;
    group.add(m);
    return m;
  }
  const major = data.roads.filter((r) => isMajor(r.c));
  const minor = data.roads.filter((r) => !isMajor(r.c));
  const roadMat = (color: number) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }));
  ribbonMesh(minor, roadMat(0x9a9b9c), 0.45);
  ribbonMesh(major.map((r) => ({ p: r.p, w: r.w * 1.18 })), roadMat(0xbdb8ad), 0.55);
  ribbonMesh(major, roadMat(0x4e5257), 0.62);
  ribbonMesh(major.map((r) => ({ p: r.p, w: 0.3 })), roadMat(0xe8e2c8), 0.68);
  const ROAD_Y = 0.62;

  // ---------- metro viaduct ----------
  {
    const deck = ribbonMesh(data.rail.map((r) => ({ p: r.p, w: 8.5 })), track(new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.9, side: THREE.DoubleSide })), 10);
    if (deck) deck.castShadow = true;
    ribbonMesh(data.rail.map((r) => ({ p: r.p, w: 2.2 })), track(new THREE.MeshStandardMaterial({ color: 0x7b4fa8, roughness: 0.6, side: THREE.DoubleSide })), 10.3);
    const piers: [number, number][] = [];
    for (const r of data.rail) {
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < L; t += 32) piers.push([ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L]);
      }
    }
    if (piers.length) {
      const pier = new THREE.InstancedMesh(track(new THREE.BoxGeometry(2.2, 10, 2.2)), track(new THREE.MeshStandardMaterial({ color: 0xbdb8ad, roughness: 0.9 })), piers.length);
      const o = new THREE.Object3D();
      piers.forEach(([x, z], i) => { o.position.set(x, 5, z); o.updateMatrix(); pier.setMatrixAt(i, o.matrix); });
      pier.castShadow = true;
      group.add(pier);
    }
  }

  // ---------- buildings (merged; per-vertex building id for picking) ----------
  const fac = T.cityFacadeTextures();
  fac.map.repeat.set(1 / T.CITY_TILE.w, 1 / T.CITY_TILE.h);
  fac.emissiveMap.repeat.set(1 / T.CITY_TILE.w, 1 / T.CITY_TILE.h);
  track(fac.map); track(fac.emissiveMap);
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
    const col = b.dummy ? colDummy : b.n && !b.estate ? colNamed : colPlain;
    for (const grp of g.groups) (grp.materialIndex === 0 ? caps : sides).push(slice(g, grp.start, grp.count, i, col));
    g.dispose();
  });
  const capMesh = new THREE.Mesh(track(mergeGeometries(caps)!), roofMat);
  const sideMesh = new THREE.Mesh(track(mergeGeometries(sides)!), wallMat);
  caps.forEach((g) => g.dispose());
  sides.forEach((g) => g.dispose());
  for (const m of [capMesh, sideMesh]) { m.castShadow = true; m.receiveShadow = true; m.userData.buildings = true; group.add(m); }

  // ---------- street trees along the major roads ----------
  {
    const R = opts.treeRadius ?? 3600;
    const pts: [number, number, number][] = [];
    let seed = 9;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const r of major) {
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        if (!L) continue;
        const nx = -(bz - az) / L, nz = (bx - ax) / L;
        for (let t = 8; t < L; t += 22) {
          const cx = ax + ((bx - ax) * t) / L, cz = az + ((bz - az) * t) / L;
          if (Math.hypot(cx, cz) > R) continue;
          for (const s of [-1, 1]) {
            const off = r.w / 2 + 4 + rnd() * 2;
            const x = cx + nx * off * s, z = cz + nz * off * s;
            if (Math.abs(x) < 50 && Math.abs(z) < 74) continue; // keep Siban's plot clear
            pts.push([x, z, 0.7 + rnd() * 0.6]);
          }
        }
      }
    }
    const max = Math.min(pts.length, 6000);
    if (max) {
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
      group.add(trunk, crown);
    }
  }

  // ---------- gates ----------
  // A portal spanning its road: two stone piers, a lit name fascia (both faces), a guard
  // booth and boom barriers. Placed by scripts/build_giftcity.py on the real road.
  {
    const stone = track(new THREE.MeshStandardMaterial({ color: 0xb9a88f, roughness: 0.85 }));
    const dark = track(new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.55, metalness: 0.3 }));
    const copper = track(new THREE.MeshStandardMaterial({ color: 0xb87a4b, roughness: 0.4, metalness: 0.6 }));
    const booth = track(new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: 0.7 }));
    const glass = track(new THREE.MeshStandardMaterial({ color: 0x6f8796, roughness: 0.2, metalness: 0.4, emissive: 0xffd9a0, emissiveIntensity: 0 }));
    nightMats.push({ mat: glass, day: 0, night: 0.6 });
    const boomMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, map: track(T.hazardTexture()) }));
    const H = 16;
    for (const gt of data.gates) {
      const span = gt.w ?? 24;
      const g = new THREE.Group();
      g.position.set(gt.x, 0, gt.z);
      // local x runs across the road, local z along it
      g.rotation.y = -(gt.a ?? 0) - Math.PI / 2;
      const half = span / 2 + 2;
      for (const sx of [-1, 1]) {
        const pier = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, H, 3.4)), stone);
        pier.position.set(sx * half, H / 2, 0); pier.castShadow = true; g.add(pier);
        const cap = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.8, 4.2)), copper);
        cap.position.set(sx * half, H + 0.4, 0); g.add(cap);
      }
      // fascia beam with the gate's name on both faces
      const sign = track(new THREE.MeshStandardMaterial({ map: track(T.gateSignTexture(gt.n)), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0 }));
      sign.emissiveMap = sign.map;
      nightMats.push({ mat: sign, day: 0, night: 0.85 });
      const beamLen = half * 2 + 3.4;
      const beam = new THREE.Mesh(track(new THREE.BoxGeometry(beamLen, 3.2, 2.4)), [dark, dark, dark, dark, sign, sign]);
      beam.position.set(0, H - 2.4, 0); beam.castShadow = true; g.add(beam);
      const rule = new THREE.Mesh(track(new THREE.BoxGeometry(beamLen + 0.6, 0.5, 2.8)), copper);
      rule.position.set(0, H - 0.6, 0); g.add(rule);
      // guard booth beside the right-hand pier, boom barriers across each half
      const bth = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 3, 3.2)), booth);
      bth.position.set(half + 4.2, 1.5, 0); bth.castShadow = true; g.add(bth);
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(3.3, 1.1, 3.3)), glass);
      win.position.set(half + 4.2, 1.9, 0); g.add(win);
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.35, 4.2)), dark);
      roof.position.set(half + 4.2, 3.2, 0); g.add(roof);
      for (const sx of [-1, 1]) {
        const boom = new THREE.Mesh(track(new THREE.BoxGeometry(half - 1.6, 0.22, 0.22)), boomMat);
        boom.position.set(sx * (half / 2 + 0.1), 1.1, sx * 1.4); g.add(boom);
      }
      g.traverse((o) => { (o as THREE.Mesh).receiveShadow = true; });
      group.add(g);
    }
  }

  // ---------- landmark pins (places shown by name only, no building) ----------
  {
    const pinMat = track(new THREE.MeshStandardMaterial({ color: 0xe0563b, roughness: 0.45, emissive: 0x5a1406, emissiveIntensity: 0.25 }));
    const poleGeo = track(new THREE.CylinderGeometry(0.5, 0.5, 26, 10));
    const headGeo = track(new THREE.SphereGeometry(3.2, 18, 12));
    const baseGeo = track(new THREE.CylinderGeometry(7, 7, 0.6, 28));
    const baseMat = track(new THREE.MeshStandardMaterial({ color: 0xe0563b, roughness: 0.8, transparent: true, opacity: 0.35 }));
    for (const l of data.labels) {
      if (l.k !== 'landmark') continue;
      const pole = new THREE.Mesh(poleGeo, pinMat);
      pole.position.set(l.x, 13, l.z);
      const head = new THREE.Mesh(headGeo, pinMat);
      head.position.set(l.x, 28.5, l.z);
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.set(l.x, 0.35, l.z);
      pole.castShadow = head.castShadow = true;
      group.add(pole, head, base);
    }
  }

  // ---------- traffic on the real roads ----------
  type Lane = { pts: XZ[]; cum: number[]; len: number; w: number };
  const lanes: Lane[] = [];
  const carR = opts.carRadius ?? 2600;
  for (const r of major) {
    if (!r.p.some(([x, z]) => Math.hypot(x, z) < carR)) continue;
    const cum = [0];
    for (let i = 1; i < r.p.length; i++) cum.push(cum[i - 1] + Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]));
    const len = cum[cum.length - 1];
    if (len > 2) lanes.push({ pts: r.p, cum, len, w: r.w });
  }
  const totalLen = lanes.reduce((s, l) => s + l.len, 0);
  // road graph: OSM ways that meet share an end node, so a car at the end of one way drives on
  // into a way that starts or ends there (or turns round at a dead end) instead of respawning
  const endKey = ([x, z]: XZ) => `${Math.round(x)},${Math.round(z)}`;
  const atEnd = new Map<string, { lane: number; start: boolean }[]>();
  lanes.forEach((l, i) => {
    for (const start of [true, false]) {
      const k = endKey(start ? l.pts[0] : l.pts[l.pts.length - 1]);
      if (!atEnd.has(k)) atEnd.set(k, []);
      atEnd.get(k)!.push({ lane: i, start });
    }
  });
  let cseed = 3;
  const crnd = () => { cseed = (cseed * 16807) % 2147483647; return cseed / 2147483647; };
  const pickLane = () => {
    let t = crnd() * totalLen;
    for (let i = 0; i < lanes.length; i++) { t -= lanes[i].len; if (t <= 0) return i; }
    return lanes.length - 1;
  };
  const carCount = lanes.length ? opts.carCount ?? 160 : 0;
  const cars = Array.from({ length: carCount }, () => {
    let lane = pickLane();
    while (lanes[lane].len < 60 && lanes.length > 1) lane = pickLane(); // start on a real stretch of road
    return { lane, s: crnd() * lanes[lane].len, dir: crnd() < 0.5 ? 1 : -1, speed: 8 + crnd() * 8 };
  });
  let carMesh: THREE.InstancedMesh | null = null;
  if (carCount) {
    carMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry(1.9, 1.4, 4.4)), track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.6 })), carCount);
    const palette = [0xf5f5f5, 0x1c1f24, 0x8a9199, 0xb23a2e, 0x2f5f9e, 0xd9d4c7, 0x3d4a3c];
    const col = new THREE.Color();
    for (let i = 0; i < carCount; i++) { col.setHex(palette[Math.floor(crnd() * palette.length)]); carMesh.setColorAt(i, col); }
    carMesh.castShadow = true;
    group.add(carMesh);
  }
  const co = new THREE.Object3D();
  function updateCars(dt: number) {
    if (!carMesh) return;
    cars.forEach((c, i) => {
      let l = lanes[c.lane];
      c.s += c.dir * c.speed * dt;
      if (c.s < 0 || c.s > l.len) {
        const over = c.s < 0 ? -c.s : c.s - l.len;
        const end = c.dir > 0 ? l.pts[l.pts.length - 1] : l.pts[0];
        const next = (atEnd.get(endKey(end)) || []).filter((e) => e.lane !== c.lane);
        if (next.length) {
          const e = next[Math.floor(crnd() * next.length)];
          c.lane = e.lane; l = lanes[c.lane];
          c.dir = e.start ? 1 : -1; // drive away from the shared node
          c.s = e.start ? Math.min(over, l.len) : Math.max(0, l.len - over);
        } else {
          c.dir = -c.dir; // dead end (or the edge of the modelled area): turn round
          c.s = c.dir > 0 ? Math.min(over, l.len) : Math.max(0, l.len - over);
        }
      }
      let k = 1;
      while (k < l.cum.length - 1 && l.cum[k] < c.s) k++;
      const a = l.pts[k - 1], b = l.pts[k];
      const segLen = l.cum[k] - l.cum[k - 1] || 1;
      const t = (c.s - l.cum[k - 1]) / segLen;
      const dx = (b[0] - a[0]) / segLen, dz = (b[1] - a[1]) / segLen;
      // drive on the left (India): offset to the left of the travel direction
      const off = Math.max(1.6, l.w * 0.27) * c.dir;
      co.position.set(a[0] + (b[0] - a[0]) * t + dz * off, ROAD_Y + 0.75, a[1] + (b[1] - a[1]) * t - dx * off);
      co.rotation.set(0, Math.atan2(dx * c.dir, dz * c.dir), 0);
      co.updateMatrix();
      carMesh!.setMatrixAt(i, co.matrix);
    });
    carMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- labels ----------
  const labels: SurroundLabel[] = [];
  const tallest = new Map<string, { b: CityData['buildings'][number]; c: XZ }>();
  for (const b of data.buildings) {
    if (!b.n) continue;
    let cx = 0, cz = 0;
    b.p.forEach(([x, z]) => { cx += x; cz += z; });
    const c: XZ = [cx / b.p.length, cz / b.p.length];
    const prev = tallest.get(b.n);
    if (!prev || b.h > prev.b.h) tallest.set(b.n, { b, c });
  }
  for (const [name, { b, c }] of tallest) {
    labels.push({ name, pos: new THREE.Vector3(c[0], b.h + 6, c[1]), kind: 'bldg', range: 700 + b.h * 14, approx: !!b.dummy, sub: `~${Math.round(b.h)} m` });
  }
  for (const l of data.labels) {
    if (l.k === 'landmark') labels.push({ name: l.n, pos: new THREE.Vector3(l.x, 34, l.z), kind: 'bldg', range: 2600, sub: 'Landmark' });
    else labels.push({ name: l.n, pos: new THREE.Vector3(l.x, 4, l.z), kind: 'area', range: 5200, sub: l.k });
  }
  // gates are wayfinding: their labels show at any distance
  for (const g of data.gates) labels.push({ name: g.n, pos: new THREE.Vector3(g.x, 22, g.z), kind: 'gate', range: Infinity });

  return {
    group,
    sideMesh,
    capMesh,
    nightMats,
    labels,
    update(dt: number) { updateCars(dt); },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}

export type Surroundings = ReturnType<typeof buildSurroundings>;
