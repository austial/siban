import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
// One home in 3D, built from its traced brochure plan (public/data/plans/*.json,
// made by scripts/trace_plans.py). Shared by the stand-alone dollhouse viewer
// and the building explorer, which places the same model on its real floor.
//
// Level groups are in plan metres: x = right on the drawing, z = down on the
// drawing, y = up, floor top at y = 0.
// ---------------------------------------------------------------------------

export type Rect = [number, number, number, number]; // x0, z0, x1, z1
export type Furn = [number, number, number, number, number, string, string]; // rect, height, kind, wall side
export type Side = 'n' | 's' | 'e' | 'w';

export interface PlanLevel {
  name: string;
  img: { ox: number; oy: number; s: number; w: number; h: number };
  bbox: Rect;
  walls: Rect[];
  windows: Rect[];
  doors: Rect[];
  rails: Rect[];
  floors: Rect[];
  furniture: Furn[];
  lifts?: Rect[];
  liftWalls?: Rect[];
  wet?: Rect[];
  entry?: [number, number] | null;
  entrySide?: Side | null;
}
export interface PlanData { id: string; scale: number; levels: PlanLevel[] }

export const WALL_H = 2.75;
export const SLAB = 0.2;
const SILL = 0.8;
const HEAD = 2.2;
const TILE_H = 2.4; // wall tiles in wet rooms

const planCache = new Map<string, Promise<PlanData>>();
let planBase = '/data/plans/';
/** where traced plan JSON lives (default /data/plans/): <base><typeId>.json */
export function setPlanBase(base: string) { planBase = base.endsWith('/') ? base : base + '/'; planCache.clear(); }
export function loadPlan(typeId: string): Promise<PlanData> {
  if (!planCache.has(typeId)) {
    planCache.set(typeId, fetch(`${planBase}${typeId}.json`).then((r) => {
      if (!r.ok) throw new Error(`plan ${typeId}: ${r.status}`);
      return r.json() as Promise<PlanData>;
    }));
  }
  const p = planCache.get(typeId)!;
  p.catch(() => planCache.delete(typeId));
  return p;
}

export function loadPlanTexture(url: string, renderer: THREE.WebGLRenderer): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Builds every level of a home. Call dispose() when the model is removed. */
export function buildPlanModel(data: PlanData, planTex: THREE.Texture) {
  const std = (color: number, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  // tiles: 600 × 300 wall tiles, 600 × 600 floor tiles (texture = 1.2 m × 0.6 m)
  const wallTileTex = canvasTex(256, 128, (c) => {
    c.fillStyle = '#e9edef'; c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#dfe4e7'; c.fillRect(128, 64, 128, 64); c.fillRect(0, 0, 128, 64);
    c.strokeStyle = '#b9c1c6'; c.lineWidth = 2;
    for (let x = 0; x <= 256; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 128); c.stroke(); }
    for (let y = 0; y <= 128; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
  });
  const floorTileTex = canvasTex(256, 128, (c) => {
    c.fillStyle = '#c9c6c0'; c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#c1beb8'; c.fillRect(128, 0, 128, 128);
    c.strokeStyle = '#9f9b94'; c.lineWidth = 2;
    for (let x = 0; x <= 256; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 128); c.stroke(); }
    c.beginPath(); c.moveTo(0, 0); c.lineTo(256, 0); c.moveTo(0, 128); c.lineTo(256, 128); c.stroke();
  });
  const showerTileTex = canvasTex(128, 128, (c) => {
    c.fillStyle = '#7d8a92'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#5f6b72'; c.lineWidth = 2;
    for (let i = 0; i <= 128; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); }
  });
  const liftTex = canvasTex(256, 256, (c) => {
    c.fillStyle = '#c9a227'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#1d1f22';
    for (let i = -256; i < 512; i += 48) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 24, 0); c.lineTo(i + 24 + 256, 256); c.lineTo(i + 256, 256); c.fill(); }
    c.fillStyle = '#1d1f22'; c.fillRect(38, 92, 180, 72);
    c.fillStyle = '#ffd24a'; c.font = 'bold 56px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('LIFT', 128, 130);
  }, false);

  const M = {
    wall: std(0xf4f1ec, 0.92),
    cap: std(0x6c6763, 0.9),
    slab: std(0xcfc9bf, 0.95),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc6d8, roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
    showerGlass: new THREE.MeshPhysicalMaterial({ color: 0xd6ecf3, roughness: 0.02, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    frame: std(0x3d4248, 0.4, { metalness: 0.6 }),
    chrome: std(0xeef2f5, 0.22, { metalness: 0.6 }),
    mirror: std(0xdcebf3, 0.05, { metalness: 0.7 }),
    woodDark: std(0x7a5236, 0.6),
    wood: std(0xc49a6c, 0.6),
    woodLight: std(0xe2cfb3, 0.7),
    sheet: std(0xfbfaf7, 0.8),
    duvet: std(0x9fb4c8, 0.9),
    fabric: std(0xb9ad9c, 0.95),
    fabricDark: std(0x8a96a3, 0.95),
    white: std(0xf7f7f5, 0.35),
    ceramic: std(0xffffff, 0.12, { metalness: 0.0 }),
    marble: std(0xe8e3da, 0.18),
    stone: std(0x6f7479, 0.3, { metalness: 0.1 }),
    green: std(0x5b8a43, 0.95),
    pot: std(0xb9774f, 0.8),
    wallTile: new THREE.MeshStandardMaterial({ map: wallTileTex, roughness: 0.25 }),
    floorTile: new THREE.MeshStandardMaterial({ map: floorTileTex, roughness: 0.45 }),
    showerTile: new THREE.MeshStandardMaterial({ map: showerTileTex, roughness: 0.5 }),
    concrete: std(0x9ba1a7, 0.95),
    liftCap: std(0xf2b53a, 0.6),
    liftShaft: new THREE.MeshStandardMaterial({ color: 0xffbf47, roughness: 0.6, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    liftCar: std(0xb8c0c7, 0.25, { metalness: 0.75 }),
    liftRoof: new THREE.MeshStandardMaterial({ map: liftTex, roughness: 0.6 }),
    shaftFloor: std(0x2a2d31, 0.9),
  };
  type MatKey = keyof typeof M;
  const mats: THREE.Material[] = Object.values(M);
  const textures = [wallTileTex, floorTileTex, showerTileTex, liftTex];
  const geometries: THREE.BufferGeometry[] = [];

  // ---- geometry helpers (everything is merged per material) ----
  const buckets = new Map<MatKey, THREE.BufferGeometry[]>();
  const put = (k: MatKey, g: THREE.BufferGeometry) => {
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(g);
  };
  const boxAt = (k: MatKey, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => {
    const w = Math.max(0.005, x1 - x0), d = Math.max(0.005, z1 - z0), h = Math.max(0.005, y1 - y0);
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    put(k, g);
  };
  const cylAt = (k: MatKey, x: number, z: number, r: number, y0: number, y1: number, rTop = r * 0.92, seg = 16) => {
    const g = new THREE.CylinderGeometry(rTop, r, Math.max(0.005, y1 - y0), seg);
    g.translate(x, (y0 + y1) / 2, z);
    put(k, g);
  };
  /** Elliptic cylinder (WC bowls, basins): radii along x and z. */
  const ovalAt = (k: MatKey, x: number, z: number, rx: number, rz: number, y0: number, y1: number, taper = 1) => {
    const g = new THREE.CylinderGeometry(taper, 1, Math.max(0.005, y1 - y0), 24);
    g.scale(rx, 1, rz);
    g.translate(x, (y0 + y1) / 2, z);
    put(k, g);
  };
  /** Vertical tiled panel facing `nx,nz`, UVs in metres so tiles keep their size. */
  const tilePanel = (k: MatKey, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, tileW: number, tileH: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) return;
    const g = new THREE.PlaneGeometry(L, y1 - y0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * L) / tileW, (uv.getY(i) * (y1 - y0)) / tileH);
    const ang = Math.atan2(bz - az, bx - ax);
    g.rotateY(-ang);
    g.translate((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2);
    put(k, g);
  };
  const tileFloor = (k: MatKey, x0: number, z0: number, x1: number, z1: number, y: number, tile: number) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / (tile * 2), (uv.getY(i) * (z1 - z0)) / tile);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    put(k, g);
  };
  const flush = (group: THREE.Group) => {
    for (const [k, geos] of buckets) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      geometries.push(merged);
      const mesh = new THREE.Mesh(merged, M[k]);
      const see = k === 'glass' || k === 'showerGlass' || k === 'liftShaft';
      mesh.castShadow = !see;
      mesh.receiveShadow = true;
      if (see) mesh.renderOrder = 2;
      group.add(mesh);
    }
    buckets.clear();
  };

  const along = (r: Rect, thick: number): Rect => {
    const [x0, z0, x1, z1] = r;
    const horiz = x1 - x0 >= z1 - z0;
    const cz = (z0 + z1) / 2, cx = (x0 + x1) / 2;
    return horiz ? [x0, cz - thick / 2, x1, cz + thick / 2] : [cx - thick / 2, z0, cx + thick / 2, z1];
  };
  const len = (r: Rect) => Math.max(r[2] - r[0], r[3] - r[1]);
  const inside = (x: number, z: number, r: Rect, m = 0) => x >= r[0] - m && x <= r[2] + m && z >= r[1] - m && z <= r[3] + m;

  /**
   * A local frame for a fixture standing against a wall: u runs along the wall
   * (0 → width), v runs away from it (0 → depth). Returns a box placer.
   */
  function frame(r: Rect, back: Side) {
    const [x0, z0, x1, z1] = r;
    const width = back === 'n' || back === 's' ? x1 - x0 : z1 - z0;
    const depth = back === 'n' || back === 's' ? z1 - z0 : x1 - x0;
    const pt = (u: number, v: number): [number, number] => {
      switch (back) {
        case 'n': return [x0 + u, z0 + v];
        case 's': return [x1 - u, z1 - v];
        case 'w': return [x0 + v, z1 - u];
        default: return [x1 - v, z0 + u];
      }
    };
    const box = (k: MatKey, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number) => {
      const a = pt(u0, v0), b = pt(u1, v1);
      boxAt(k, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), y0, y1);
    };
    const oval = (k: MatKey, u: number, v: number, ru: number, rv: number, y0: number, y1: number, taper = 1) => {
      const [x, z] = pt(u, v);
      const alongX = back === 'n' || back === 's';
      ovalAt(k, x, z, alongX ? ru : rv, alongX ? rv : ru, y0, y1, taper);
    };
    const cyl = (k: MatKey, u: number, v: number, r: number, y0: number, y1: number, rTop = r) => {
      const [x, z] = pt(u, v);
      cylAt(k, x, z, r, y0, y1, rTop, 12);
    };
    return { width, depth, box, oval, cyl, pt };
  }

  // ---- washroom fittings ----
  function wc(r: Rect, back: Side) {
    const f = frame(r, back);
    const c = f.width / 2;
    // concealed cistern box with a chrome flush plate, wall-hung pan, seat
    f.box('white', c - 0.3, c + 0.3, 0, 0.16, 0, 1.12);
    f.box('chrome', c - 0.11, c + 0.11, 0.16, 0.172, 0.94, 1.08);
    const pv = 0.16 + 0.27;
    f.oval('ceramic', c, pv, 0.18, 0.27, 0.22, 0.4, 1.08);
    f.oval('white', c, pv + 0.01, 0.19, 0.28, 0.4, 0.425);
    f.box('ceramic', c - 0.16, c + 0.16, 0.16, 0.3, 0.2, 0.4);
  }
  function vanity(r: Rect, back: Side) {
    const f = frame(r, back);
    const d = Math.min(0.52, Math.max(0.42, f.depth));
    const c = f.width / 2;
    f.box('woodDark', 0.02, f.width - 0.02, 0, d - 0.03, 0.3, 0.8);          // wall-hung cabinet
    f.box('marble', 0, f.width, 0, d, 0.8, 0.84);                           // stone top
    f.oval('ceramic', c, d * 0.52, Math.min(0.22, f.width / 2 - 0.05), 0.16, 0.84, 0.97, 1.12); // vessel basin
    f.cyl('chrome', c, 0.07, 0.018, 0.84, 1.1);                              // mixer
    f.box('chrome', c - 0.015, c + 0.015, 0.07, 0.2, 1.08, 1.1);             // spout
    const mw = Math.min(0.9, f.width - 0.04);
    f.box('mirror', c - mw / 2, c + mw / 2, 0, 0.02, 1.15, 1.95);            // mirror
    f.box('frame', c - mw / 2, c + mw / 2, 0, 0.03, 1.95, 1.98);
  }
  function ledge(r: Rect, back: Side) {
    const f = frame(r, back);
    f.box('marble', 0, f.width, 0, Math.min(0.3, f.depth), 1.0, 1.04);
  }
  function showerTray(r: Rect, back: Side) {
    const f = frame(r, back);
    f.box('showerTile', 0, f.width, 0, f.depth, 0, 0.04);
    f.box('showerGlass', 0, f.width, f.depth - 0.01, f.depth, 0.04, 2.0);
    showerHead(f, f.width / 2);
  }
  function showerHead(f: ReturnType<typeof frame>, u: number) {
    f.cyl('chrome', u, 0.04, 0.014, 0.95, 2.1);            // riser
    f.box('chrome', u - 0.012, u + 0.012, 0.04, 0.32, 2.09, 2.12); // arm
    f.cyl('chrome', u, 0.32, 0.12, 2.06, 2.08, 0.12);       // rain head
    f.box('chrome', u - 0.07, u + 0.07, 0.0, 0.06, 1.02, 1.12); // mixer
  }

  function washrooms(L: PlanLevel, wallsAll: Rect[]) {
    const sanit = L.furniture.filter((f) => f[5] === 'sanitary');
    const kindOf = (f: Furn) => {
      const a = Math.min(f[2] - f[0], f[3] - f[1]), b = Math.max(f[2] - f[0], f[3] - f[1]);
      if (a <= 0.47 && b >= 0.5 && b <= 0.9) return 'wc';
      if (a <= 0.45 && b > 0.9) return 'ledge';
      if (a >= 0.85 && b >= 0.85) return 'tray';
      return 'vanity';
    };
    const nearestSide = (f: Furn, room: Rect | undefined): Side => {
      if (f[6]) return f[6] as Side;
      if (!room) return 'n';
      const d: Record<Side, number> = { n: f[1] - room[1], s: room[3] - f[3], w: f[0] - room[0], e: room[2] - f[2] };
      return (Object.keys(d) as Side[]).reduce((a, b) => (d[a] <= d[b] ? a : b));
    };
    const rooms = L.wet || [];
    const roomOf = (f: Furn) => rooms.find((r) => inside((f[0] + f[2]) / 2, (f[1] + f[3]) / 2, r, 0.05));

    for (const f of sanit) {
      const k = kindOf(f);
      const room = roomOf(f);
      // the WC pan points away from the wall along its long axis
      let back = nearestSide(f, room);
      const w = f[2] - f[0], d = f[3] - f[1];
      if (k === 'wc') {
        const longZ = d >= w;
        if (longZ && (back === 'w' || back === 'e')) back = room && (f[1] - room[1]) < (room[3] - f[3]) ? 'n' : 's';
        if (!longZ && (back === 'n' || back === 's')) back = room && (f[0] - room[0]) < (room[2] - f[2]) ? 'w' : 'e';
      }
      const r: Rect = [f[0], f[1], f[2], f[3]];
      if (k === 'wc') wc(r, back);
      else if (k === 'ledge') ledge(r, back);
      else if (k === 'tray') showerTray(r, back);
      else vanity(r, back);
    }

    // tiles + a walk-in shower at the free end of each toilet
    const hasWall = (x: number, z: number) => wallsAll.some((r) => inside(x, z, r, 0.02));
    for (const room of rooms) {
      const [x0, z0, x1, z1] = room;
      const fx = sanit.filter((f) => inside((f[0] + f[2]) / 2, (f[1] + f[3]) / 2, room, 0.05));
      tileFloor('floorTile', x0, z0, x1, z1, 0.006, 0.6);
      // wall tiles where there is a wall behind the room edge (not across doorways)
      const edges: [number, number, number, number, number, number][] = [
        [x0, z0, x1, z0, 0, -1], [x1, z1, x0, z1, 0, 1], [x0, z1, x0, z0, -1, 0], [x1, z0, x1, z1, 1, 0],
      ];
      for (const [ax, az, bx, bz, nx, nz] of edges) {
        const L2 = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L2 / 0.1));
        let runStart = -1;
        for (let i = 0; i <= n; i++) {
          const t = Math.min(1, (i + 0.5) / n);
          const px = ax + (bx - ax) * t + nx * 0.08, pz = az + (bz - az) * t + nz * 0.08;
          const ok = i < n && hasWall(px, pz);
          if (ok && runStart < 0) runStart = i;
          if ((!ok || i === n) && runStart >= 0) {
            const t0 = runStart / n, t1 = i / n;
            const off = -0.006; // just in front of the wall face
            tilePanel('wallTile',
              ax + (bx - ax) * t0 + nx * off, az + (bz - az) * t0 + nz * off,
              ax + (bx - ax) * t1 + nx * off, az + (bz - az) * t1 + nz * off, 0, TILE_H, 0.6, 0.3);
            runStart = -1;
          }
        }
      }
      // shower zone: a toilet (it has a WC) with ≥ 0.8 m clear at one end of its long axis
      if (!fx.some((f) => kindOf(f) === 'wc') || fx.some((f) => kindOf(f) === 'tray')) continue;
      const longX = x1 - x0 >= z1 - z0;
      const lo = longX ? x0 : z0, hi = longX ? x1 : z1;
      const fLo = Math.min(...fx.map((f) => (longX ? f[0] : f[1])));
      const fHi = Math.max(...fx.map((f) => (longX ? f[2] : f[3])));
      const freeLo = fLo - lo, freeHi = hi - fHi;
      const free = Math.max(freeLo, freeHi);
      if (free < 0.8 || hi - lo < 1.7) continue;
      const span = Math.min(1.2, free);
      const atLo = freeLo >= freeHi;
      const zone: Rect = longX
        ? (atLo ? [x0, z0, x0 + span, z1] : [x1 - span, z0, x1, z1])
        : (atLo ? [x0, z0, x1, z0 + span] : [x0, z1 - span, x1, z1]);
      tileFloor('showerTile', zone[0], zone[1], zone[2], zone[3], 0.008, 0.3);
      // the end wall carries the shower; glass screen across part of the zone edge
      const back: Side = longX ? (atLo ? 'w' : 'e') : (atLo ? 'n' : 's');
      const f = frame(zone, back);
      showerHead(f, f.width / 2);
      f.box('chrome', f.width / 2 - 0.06, f.width / 2 + 0.06, f.depth / 2 - 0.06, f.depth / 2 + 0.06, 0.009, 0.012); // drain
      const sw = Math.min(f.width, Math.max(0.7, f.width * 0.65));
      f.box('showerGlass', 0, sw, f.depth - 0.012, f.depth, 0.01, 2.0);
      f.box('chrome', 0, sw, f.depth - 0.02, f.depth + 0.008, 1.98, 2.0);
    }
  }

  function lifts(L: PlanLevel) {
    for (const r of L.liftWalls || []) {
      boxAt('concrete', r[0], r[1], r[2], r[3], -SLAB, WALL_H);
      boxAt('liftCap', r[0], r[1], r[2], r[3], WALL_H, WALL_H + 0.02);
    }
    for (const [x0, z0, x1, z1] of L.lifts || []) {
      boxAt('shaftFloor', x0, z0, x1, z1, -SLAB, -0.05);
      boxAt('liftShaft', x0, z0, x1, z1, -0.05, WALL_H + 0.6);
      const i = 0.16;
      boxAt('liftCar', x0 + i, z0 + i, x1 - i, z1 - i, 0.0, 2.3);
      // roof hatch with LIFT marking
      const g = new THREE.PlaneGeometry(x1 - x0 - 2 * i - 0.04, z1 - z0 - 2 * i - 0.04);
      g.rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, 2.302, (z0 + z1) / 2);
      put('liftRoof', g);
    }
  }

  function buildLevel(L: PlanLevel): THREE.Group {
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
    geometries.push(fg);
    const floorMat = new THREE.MeshStandardMaterial({ map: planTex, roughness: 0.82 });
    mats.push(floorMat);
    const floor = new THREE.Mesh(fg, floorMat);
    floor.receiveShadow = true;
    g.add(floor);

    for (const r of L.walls) {
      boxAt('wall', r[0], r[1], r[2], r[3], 0, WALL_H);
      boxAt('cap', r[0], r[1], r[2], r[3], WALL_H, WALL_H + 0.012);
    }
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
    for (const r of L.doors) {
      if (len(r) < 0.45) continue;
      boxAt('wall', r[0], r[1], r[2], r[3], 2.15, WALL_H);
      boxAt('cap', r[0], r[1], r[2], r[3], WALL_H, WALL_H + 0.012);
    }
    for (const r of L.rails) {
      if (len(r) < 0.3) continue;
      const p = along(r, 0.025);
      boxAt('glass', p[0], p[1], p[2], p[3], 0, 1.05);
      const t = along(r, 0.05);
      boxAt('frame', t[0], t[1], t[2], t[3], 1.05, 1.1);
    }
    for (const f of L.furniture) if (f[5] !== 'sanitary') furnish(f);
    washrooms(L, [...L.walls, ...L.windows]);
    lifts(L);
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
        const head = (side || (d > w ? 'n' : 'w')) as Side;
        const f = frame([x0, z0, x1, z1], head);
        const pw = Math.min(0.62, (f.width - 0.2) / 2);
        f.box('fabricDark', 0, f.width, 0, 0.08, 0, 1.05);
        f.box('duvet', 0.02, f.width - 0.02, 0.75, f.depth - 0.02, 0.5, 0.54);
        f.box('sheet', f.width / 2 - 0.04 - pw, f.width / 2 - 0.04, 0.14, 0.48, 0.5, 0.63);
        f.box('sheet', f.width / 2 + 0.04, f.width / 2 + 0.04 + pw, 0.14, 0.48, 0.5, 0.63);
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

  const levels = data.levels.map((L) => buildLevel(L));
  return {
    levels,
    dispose() {
      geometries.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
