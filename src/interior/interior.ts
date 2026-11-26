import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { UnitType } from '../data/types';

// ---------------------------------------------------------------------------
// A furnished, walkable interior generated procedurally from a unit's room
// schedule (room names + dimensions). It is an INDICATIVE furnished layout —
// the exact plan arrangement is not recoverable from the 2D plans, so rooms are
// arranged into a plausible apartment (open public zone at the front, bedrooms
// and baths off it, balcony on the exterior) with type-appropriate furniture.
// ---------------------------------------------------------------------------

type Kind =
  | 'living' | 'dining' | 'kitchen' | 'lounge' | 'family'
  | 'bedroom' | 'master' | 'study'
  | 'toilet' | 'balcony' | 'utility' | 'foyer' | 'store' | 'dressing' | 'other';

interface Room {
  kind: Kind;
  name: string;
  w: number; // width (x)
  d: number; // depth (z)
  x: [number, number];
  z: [number, number];
}

export interface RoomRef { name: string; center: THREE.Vector3; kind: Kind }

export interface InteriorApi {
  dispose(): void;
  setMode(m: 'fp' | 'doll'): void;
  gotoRoom(i: number): void;
  reset(): void;
  rooms: RoomRef[];
  input: { f: number; b: number; l: number; r: number; look: { x: number; y: number } };
  resize(): void;
}

const WALL_H = 2.85;
const EYE = 1.62;
const TH = 0.1; // wall half-thickness-ish

function classify(name: string): Kind {
  const n = name.toLowerCase();
  if (/(master|m\.?\s?bed)/.test(n)) return 'master';
  if (/bed/.test(n)) return 'bedroom';
  if (/(toilet|bath|w\.?c|powder)/.test(n)) return 'toilet';
  if (/(balcon|terrace|deck|sit-?out|sit out)/.test(n)) return 'balcony';
  if (/kitchen/.test(n)) return 'kitchen';
  if (/(dining)/.test(n)) return 'dining';
  if (/(living|hall|family|lounge|great)/.test(n)) return n.includes('family') ? 'family' : n.includes('lounge') ? 'lounge' : 'living';
  if (/study/.test(n)) return 'study';
  if (/(utility|wash)/.test(n)) return 'utility';
  if (/(foyer|entry|entrance)/.test(n)) return 'foyer';
  if (/(dress)/.test(n)) return 'dressing';
  if (/(store|cloak|wardrobe)/.test(n)) return 'store';
  return 'other';
}

function dims(txt: string): [number, number] | null {
  const m = txt.match(/(\d+\.?\d*)\s*[×x]\s*(\d+\.?\d*)/);
  if (!m) return null;
  return [parseFloat(m[1]), parseFloat(m[2])];
}

function layout(type: UnitType): Room[] {
  const parsed: Room[] = [];
  for (const [name, txt] of type.rooms) {
    const kind = classify(name);
    const d = dims(txt);
    let w = d ? d[0] : 2.4;
    let depth = d ? d[1] : 2.4;
    if (kind === 'toilet') { w = Math.min(w, 2.2); depth = Math.min(depth, 2.4); }
    if (w < 1 && depth >= 1) [w, depth] = [depth, w];
    parsed.push({ kind, name, w: Math.max(1, w), d: Math.max(1, depth), x: [0, 0], z: [0, 0] });
  }

  const publicKinds: Kind[] = ['living', 'dining', 'kitchen', 'lounge', 'family'];
  const pub = parsed.filter((r) => publicKinds.includes(r.kind));
  const outdoor = parsed.filter((r) => r.kind === 'balcony');
  const back = parsed.filter((r) => !publicKinds.includes(r.kind) && r.kind !== 'balcony' && r.kind !== 'foyer');
  const foyer = parsed.filter((r) => r.kind === 'foyer');

  // Great room: combine the public rooms into one open space, full width.
  const pubW = Math.max(4.2, pub.reduce((s, r) => s + r.w, 0) * 0.82);
  const pubD = Math.max(4.2, Math.max(0, ...pub.map((r) => r.d)) + 0.6);

  // Back band: bedrooms, baths, study, utility, store laid side by side.
  const backOrder = [...back].sort((a, b) => kindRank(a.kind) - kindRank(b.kind));
  const backW = backOrder.reduce((s, r) => s + r.w, 0) + 0.0;
  const backD = Math.max(3.0, Math.max(3.0, ...backOrder.map((r) => r.d)));

  const W = Math.max(pubW, backW, 4.5);
  const result: Room[] = [];

  // public occupies z 0..pubD, centred in W
  for (const r of pub) { r.x = [0, W]; r.z = [0, pubD]; }
  const greatRoom: Room = { kind: 'living', name: 'Great room', w: W, d: pubD, x: [0, W], z: [0, pubD] };

  // back rooms z: pubD .. pubD+backD, packed across W (centred)
  let bx = (W - backW) / 2;
  for (const r of backOrder) {
    r.x = [bx, bx + r.w];
    r.z = [pubD, pubD + backD];
    bx += r.w;
    result.push(r);
  }

  // balcony on front exterior (z negative), width = living-ish
  for (const r of outdoor) {
    const bw = Math.min(W * 0.62, Math.max(2.4, r.w));
    r.x = [(W - bw) / 2, (W + bw) / 2];
    r.z = [-Math.min(2.2, Math.max(1.2, r.d)), 0];
    result.push(r);
  }

  // foyer tucked to the left of the great room entry
  for (const r of foyer) { r.x = [0.1, 1.9]; r.z = [0.1, 1.9]; result.push(r); }

  // attach meta list used by builder: greatRoom first, then the sub public rooms
  (result as Room[] & { great?: Room; pub?: Room[]; W?: number; pubD?: number; backD?: number }).great = greatRoom;
  (result as any).pub = pub;
  (result as any).W = W;
  (result as any).pubD = pubD;
  (result as any).backD = backD;
  return result;
}

function kindRank(k: Kind): number {
  const order: Kind[] = ['master', 'bedroom', 'study', 'toilet', 'dressing', 'store', 'utility', 'other'];
  const i = order.indexOf(k);
  return i < 0 ? 99 : i;
}

export function createInterior(container: HTMLElement, type: UnitType): InteriorApi {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef1f4);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  const dollCam = new THREE.PerspectiveCamera(42, 1, 0.1, 400);

  // ---- materials ----
  const M = {
    wall: new THREE.MeshStandardMaterial({ color: 0xf1ece4, roughness: 0.95 }),
    wallOut: new THREE.MeshStandardMaterial({ color: 0xe7e0d5, roughness: 0.95, side: THREE.DoubleSide }),
    wood: new THREE.MeshStandardMaterial({ color: 0xb9895a, roughness: 0.6 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x6f4a2f, roughness: 0.55 }),
    tile: new THREE.MeshStandardMaterial({ color: 0xdfe2e2, roughness: 0.35, metalness: 0.05 }),
    tileDark: new THREE.MeshStandardMaterial({ color: 0x8c9499, roughness: 0.3 }),
    rug: new THREE.MeshStandardMaterial({ color: 0xb4532f, roughness: 1 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0xcdc3b2, roughness: 0.9 }),
    fabricDark: new THREE.MeshStandardMaterial({ color: 0x5b6b7a, roughness: 0.9 }),
    sheet: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.85 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.35, metalness: 0.7 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.15, metalness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.3, metalness: 0.2 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xaecfdc, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, transmission: 0.3, side: THREE.DoubleSide }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.2, emissive: 0x16222e, emissiveIntensity: 0.6 }),
    green: new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 1 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x2f8fd8, roughness: 0.5 }),
    ceil: new THREE.MeshStandardMaterial({ color: 0xf6f4f0, roughness: 1, side: THREE.DoubleSide }),
    light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 0.9 }),
  };
  const mats = Object.values(M);

  const root = new THREE.Group();
  scene.add(root);
  const ceilGroup = new THREE.Group();
  root.add(ceilGroup);
  const colliders: THREE.Box3[] = [];

  const rooms = layout(type);
  const meta = rooms as any;
  const W: number = meta.W;
  const pubD: number = meta.pubD;
  const backD: number = meta.backD;
  const great: Room = meta.great;
  const pub: Room[] = meta.pub;
  const hasBalcony = rooms.some((r) => r.kind === 'balcony');
  const balcony = rooms.find((r) => r.kind === 'balcony');
  const zFront = balcony ? balcony.z[0] : 0;
  const zBack = pubD + backD;

  // ---------- box helper ----------
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0, collide = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    if (collide) { m.updateMatrixWorld(); colliders.push(new THREE.Box3().setFromObject(m)); }
    return m;
  };
  const plane = (w: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // ---------- wall builder with door / window openings ----------
  type Open = { door?: boolean; windowW?: number } | null;
  function wall(ax: number, az: number, bx: number, bz: number, open: Open = null, mat = M.wall) {
    const len = Math.hypot(bx - ax, bz - az);
    const ang = Math.atan2(bz - az, bx - ax);
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const place = (segLen: number, offset: number, y: number, h: number) => {
      const px = cx + Math.cos(ang) * offset;
      const pz = cz + Math.sin(ang) * offset;
      box(segLen, h, TH * 2, mat, px, y, pz, ang, true);
    };
    if (open?.door) {
      const dw = 0.95, side = (len - dw) / 2;
      place(side, -(dw / 2 + side / 2), WALL_H / 2, WALL_H);
      place(side, dw / 2 + side / 2, WALL_H / 2, WALL_H);
      place(len, 0, WALL_H - 0.25, 0.5); // lintel
    } else if (open?.windowW) {
      const ww = Math.min(open.windowW, len - 0.6);
      const side = (len - ww) / 2;
      place(side, -(ww / 2 + side / 2), WALL_H / 2, WALL_H);
      place(side, ww / 2 + side / 2, WALL_H / 2, WALL_H);
      place(ww, 0, 0.45, 0.9); // sill
      place(ww, 0, WALL_H - 0.3, 0.6); // head
      // glass
      const gx = cx, gz = cz;
      const g = new THREE.Mesh(new THREE.PlaneGeometry(ww, 1.35), M.glass);
      g.position.set(gx, 1.57, gz);
      g.rotation.y = ang + Math.PI / 2;
      root.add(g);
    } else {
      place(len, 0, WALL_H / 2, WALL_H);
    }
  }

  // ---------- floors & ceilings per room ----------
  const floorMatFor = (k: Kind) => (k === 'kitchen' || k === 'toilet' || k === 'utility' ? M.tile : k === 'balcony' ? M.woodDark : M.wood);
  function roomFloorCeil(x: [number, number], z: [number, number], k: Kind) {
    const w = x[1] - x[0], d = z[1] - z[0], cx = (x[0] + x[1]) / 2, cz = (z[0] + z[1]) / 2;
    plane(w, d, floorMatFor(k), cx, 0.01, cz);
    if (k !== 'balcony') {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.ceil);
      c.rotation.x = Math.PI / 2;
      c.position.set(cx, WALL_H, cz);
      ceilGroup.add(c);
      // downlights
      const nx = Math.max(1, Math.round(w / 2.2)), nz = Math.max(1, Math.round(d / 2.2));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), M.light);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(x[0] + (i + 0.5) * (w / nx), WALL_H - 0.02, z[0] + (j + 0.5) * (d / nz));
        ceilGroup.add(disc);
      }
    }
  }

  // ---------- assemble shell ----------
  roomFloorCeil([0, W], [0, pubD], 'living');
  // public exterior walls
  wall(0, 0, W, 0, hasBalcony ? { door: true } : { windowW: W * 0.7 }, M.wallOut); // front (to balcony/outside)
  wall(0, 0, 0, pubD, { door: true }, M.wallOut); // left wall with entry door
  wall(W, 0, W, pubD, { windowW: pubD * 0.5 }, M.wallOut); // right

  // back rooms
  const backRooms = rooms.filter((r) => r.z[0] === pubD);
  for (const r of backRooms) {
    roomFloorCeil(r.x, r.z, r.kind);
    wall(r.x[0], r.z[0], r.x[1], r.z[0], { door: true }); // front wall → doorway to public
    wall(r.x[0], r.z[1], r.x[1], r.z[1], r.kind === 'toilet' ? null : { windowW: r.w * 0.55 }, M.wallOut); // back exterior
    wall(r.x[0], r.z[0], r.x[0], r.z[1]); // left
    wall(r.x[1], r.z[0], r.x[1], r.z[1]); // right
  }
  // outer back wall ends (fill gaps where back band narrower than W)
  if (backRooms.length) {
    const bx0 = Math.min(...backRooms.map((r) => r.x[0]));
    const bx1 = Math.max(...backRooms.map((r) => r.x[1]));
    if (bx0 > 0.02) { plane(bx0, backD, M.wood, bx0 / 2, 0.01, pubD + backD / 2); wall(0, zBack, bx0, zBack, null, M.wallOut); wall(bx0, pubD, bx0, zBack); }
    if (bx1 < W - 0.02) { plane(W - bx1, backD, M.wood, (bx1 + W) / 2, 0.01, pubD + backD / 2); wall(bx1, zBack, W, zBack, null, M.wallOut); wall(bx1, pubD, bx1, zBack); }
  } else {
    wall(0, zBack, W, zBack, { windowW: W * 0.6 }, M.wallOut);
  }

  // balcony
  if (balcony) {
    plane(balcony.x[1] - balcony.x[0], -zFront, M.woodDark, (balcony.x[0] + balcony.x[1]) / 2, 0.02, zFront / 2);
    const railY = 0.55;
    const rail = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
      box(len, 1.1, 0.04, M.glass, (ax + bx) / 2, railY + 0.55, (az + bz) / 2, ang);
      box(len, 0.06, 0.08, M.metal, (ax + bx) / 2, railY + 1.12, (az + bz) / 2, ang);
    };
    rail(balcony.x[0], zFront, balcony.x[1], zFront);
    rail(balcony.x[0], zFront, balcony.x[0], 0);
    rail(balcony.x[1], zFront, balcony.x[1], 0);
    furnishBalcony(balcony);
  }

  // outer floor extent / baseboard shadow catcher
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(W + 20, (zBack - zFront) + 20), new THREE.ShadowMaterial({ opacity: 0.18 }));
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(W / 2, 0.005, (zFront + zBack) / 2);
  shadowPlane.receiveShadow = true;
  root.add(shadowPlane);

  // ---------- furniture ----------
  furnishPublic();
  for (const r of backRooms) furnishBack(r);

  function furnishPublic() {
    // split the great room width into living / dining / kitchen zones based on which sub-rooms exist
    const hasK = pub.some((r) => r.kind === 'kitchen') || /kitchen/i.test(great.name) || pub.some((r) => /kitchen/i.test(r.name));
    const kW = hasK ? Math.min(2.8, W * 0.3) : 0;
    const kitchenLeft = true;
    const kx = kitchenLeft ? [0, kW] : [W - kW, W];
    const livingZone = kitchenLeft ? [kW, W] : [0, W - kW];
    const lz0 = livingZone[0], lz1 = livingZone[1], lw = lz1 - lz0;

    // living: sofa facing the front window, coffee table, rug, TV unit on the back-ish side
    const lcx = lz0 + lw * 0.5;
    const rug = plane(Math.min(3.4, lw - 0.8), 2.3, M.rug, lcx, 0.02, pubD * 0.42);
    void rug;
    // sofa along back of living (facing front window)
    box(Math.min(2.6, lw - 1), 0.75, 0.95, M.fabric, lcx, 0.38, pubD * 0.66, 0);
    box(Math.min(2.6, lw - 1), 0.4, 0.2, M.fabricDark, lcx, 0.78, pubD * 0.66 + 0.36, 0); // back cushion
    box(0.95, 0.4, 0.95, M.fabric, lcx - Math.min(1.1, lw / 3), 0.5, pubD * 0.5, 0); // armchair
    box(1.1, 0.35, 0.6, M.woodDark, lcx, 0.18, pubD * 0.42, 0); // coffee table
    // TV console near front, TV on a low media wall
    box(1.8, 0.4, 0.42, M.woodDark, lcx, 0.2, pubD * 0.12, 0);
    box(1.5, 0.85, 0.05, M.screen, lcx, 0.95, pubD * 0.1, 0);
    // dining between living and kitchen if dining present, else a small table
    const dcx = hasK ? (kitchenLeft ? kW + 0.9 : W - kW - 0.9) : lcx;
    if (pub.some((r) => r.kind === 'dining') || pub.length) {
      box(1.5, 0.08, 0.9, M.wood, dcx, 0.74, pubD * 0.5, 0); // table top
      box(1.4, 0.72, 0.1, M.woodDark, dcx, 0.37, pubD * 0.5, 0); // base
      for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
        box(0.42, 0.5, 0.42, M.fabricDark, dcx + i * 0.55, 0.26, pubD * 0.5 + j * 0.42, 0);
      }
      // pendant
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16), M.light);
      p.position.set(dcx, WALL_H - 0.45, pubD * 0.5); root.add(p);
    }
    // kitchen counter run along the exterior wall of the kitchen zone
    if (hasK) {
      const cxs = kitchenLeft ? kx[0] + 0.32 : kx[1] - 0.32;
      box(0.62, 0.9, pubD * 0.72, M.white, cxs, 0.45, pubD * 0.5, 0, false); // base counter
      box(0.64, 0.05, pubD * 0.72, M.stone, cxs, 0.92, pubD * 0.5, 0); // worktop
      box(0.5, 0.7, pubD * 0.6, M.woodDark, cxs, WALL_H - 0.45, pubD * 0.5, 0); // upper cabinets
      // appliances
      box(0.6, 0.9, 0.65, M.chrome, cxs + (kitchenLeft ? 0.02 : -0.02), 0.45, pubD * 0.2, 0); // fridge-ish
      // island
      box(1.5, 0.9, 0.8, M.white, (kx[0] + kx[1]) / 2 + (kitchenLeft ? 0.9 : -0.9), 0.45, pubD * 0.5, 0);
      box(1.56, 0.05, 0.86, M.stone, (kx[0] + kx[1]) / 2 + (kitchenLeft ? 0.9 : -0.9), 0.92, pubD * 0.5, 0);
    }
    // entry console (foyer) near the left door
    box(0.9, 0.8, 0.3, M.woodDark, 0.6, 0.4, 1.1, 0);
    box(0.5, 1.1, 0.03, M.glass, 0.35, 1.5, 1.1, Math.PI / 2);
  }

  function furnishBack(r: Room) {
    const cx = (r.x[0] + r.x[1]) / 2, cz = (r.z[0] + r.z[1]) / 2;
    const w = r.w, d = r.z[1] - r.z[0];
    if (r.kind === 'bedroom' || r.kind === 'master') {
      const bw = r.kind === 'master' ? 1.8 : 1.5;
      // bed against back wall
      box(bw, 0.5, 2.0, M.woodDark, cx, 0.25, r.z[1] - 1.15, 0);
      box(bw, 0.28, 1.95, M.sheet, cx, 0.62, r.z[1] - 1.15, 0); // mattress/duvet
      box(bw, 0.5, 0.25, M.fabricDark, cx, 0.75, r.z[1] - 0.2, 0); // headboard
      for (const s of [-1, 1]) box(0.45, 0.45, 0.4, M.wood, cx + s * (bw / 2 + 0.3), 0.23, r.z[1] - 0.3, 0);
      // wardrobe along a side wall
      box(0.6, WALL_H - 0.25, Math.min(2.2, d - 0.6), M.wall, r.x[0] + 0.32, (WALL_H - 0.25) / 2, cz, 0);
      box(0.02, WALL_H - 0.4, Math.min(2.2, d - 0.6), M.woodDark, r.x[0] + 0.63, (WALL_H - 0.25) / 2, cz, 0);
      if (r.kind === 'master') box(1.0, 0.45, 0.45, M.fabric, cx, 0.23, r.z[1] - 2.3, 0); // bench
      plane(Math.min(2.0, w - 0.8), Math.min(1.5, d - 1.5), M.rug, cx, 0.02, r.z[1] - 1.6);
    } else if (r.kind === 'toilet') {
      plane(w - 0.1, d - 0.1, M.tile, cx, 0.015, cz); // override wood with tile already tile
      box(0.4, 0.42, 0.6, M.white, r.x[0] + 0.35, 0.21, r.z[1] - 0.5, 0); // WC
      box(0.38, 0.2, 0.5, M.white, r.x[0] + 0.35, 0.52, r.z[1] - 0.5, 0);
      box(0.6, 0.15, 0.4, M.white, r.x[1] - 0.4, 0.82, r.z[1] - 0.35, 0); // basin
      box(0.5, 0.6, 0.03, M.glass, r.x[1] - 0.4, 1.4, r.z[1] - 0.25, 0); // mirror
      // shower glass corner
      box(0.04, 2.0, Math.min(1.0, d * 0.5), M.glass, r.x[0] + 0.95, 1.0, r.z[0] + 0.55, 0);
      plane(0.9, 0.9, M.tileDark, r.x[0] + 0.5, 0.02, r.z[0] + 0.5);
    } else if (r.kind === 'study') {
      box(1.3, 0.05, 0.6, M.wood, cx, 0.74, r.z[1] - 0.5, 0); box(1.26, 0.72, 0.06, M.metal, cx, 0.37, r.z[1] - 0.5, 0);
      box(0.5, 0.5, 0.5, M.fabricDark, cx, 0.25, r.z[1] - 1.1, 0);
      box(0.9, WALL_H - 0.6, 0.3, M.woodDark, r.x[0] + 0.35, (WALL_H - 0.6) / 2, cz, 0);
    } else if (r.kind === 'utility') {
      box(0.6, 0.85, 0.6, M.white, cx, 0.42, r.z[1] - 0.5, 0);
      box(0.5, 0.5, 0.5, M.chrome, cx, 0.25, r.z[1] - 0.5, 0);
    } else {
      box(0.5, WALL_H - 0.6, Math.min(1.8, d - 0.6), M.woodDark, r.x[0] + 0.3, (WALL_H - 0.6) / 2, cz, 0); // shelving
    }
  }

  function furnishBalcony(r: Room) {
    const cx = (r.x[0] + r.x[1]) / 2;
    box(0.55, 0.42, 0.55, M.fabric, cx - 0.7, 0.23, r.z[0] + 0.6, 0);
    box(0.55, 0.42, 0.55, M.fabric, cx + 0.7, 0.23, r.z[0] + 0.6, 0);
    box(0.5, 0.42, 0.5, M.woodDark, cx, 0.21, r.z[0] + 0.6, 0);
    box(0.4, 0.5, 0.4, M.green, r.x[1] - 0.4, 0.25, r.z[1] - 0.4, 0);
    box(0.45, 0.6, 0.45, M.green, r.x[0] + 0.4, 0.3, r.z[1] - 0.4, 0);
  }

  // ---------- lights ----------
  const amb = new THREE.AmbientLight(0xffffff, 0.28);
  scene.add(amb);
  const sun = new THREE.DirectionalLight(0xfff0dc, 1.05);
  sun.position.set(W * 0.3, 7, zFront - 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -2; sc.right = W + 2; sc.top = 2; sc.bottom = -(zBack - zFront) - 2; sc.near = 0.5; sc.far = 40;
  sun.target.position.set(W / 2, 0, (zFront + zBack) / 2);
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight(0xfff2d8, 10, 15, 2);
  fill.position.set(W / 2, WALL_H - 0.2, pubD * 0.5);
  scene.add(fill);
  backRooms.forEach((r) => {
    const p = new THREE.PointLight(0xfff2d8, 4.5, 9, 2);
    p.position.set((r.x[0] + r.x[1]) / 2, WALL_H - 0.2, (r.z[0] + r.z[1]) / 2);
    scene.add(p);
  });

  // ---------- room refs for navigation ----------
  const roomRefs: RoomRef[] = [
    { name: pub.length ? 'Living / Dining' : 'Great room', center: new THREE.Vector3(W / 2, EYE, pubD * 0.55), kind: 'living' },
    ...backRooms.map((r) => ({ name: r.name, center: new THREE.Vector3((r.x[0] + r.x[1]) / 2, EYE, (r.z[0] + r.z[1]) / 2 + 0.3), kind: r.kind })),
  ];
  if (balcony) roomRefs.push({ name: 'Balcony', center: new THREE.Vector3((balcony.x[0] + balcony.x[1]) / 2, EYE, balcony.z[0] + 0.6), kind: 'balcony' });

  // ---------- camera control ----------
  let mode: 'fp' | 'doll' = 'fp';
  const yawPitch = { yaw: 0, pitch: -0.02 };
  const spawn = new THREE.Vector3(W / 2, EYE, pubD * 0.34);
  function resetFp() {
    camera.position.copy(spawn);
    yawPitch.yaw = Math.PI; yawPitch.pitch = -0.03; // look toward front window (−z)
  }
  resetFp();

  const centerDoll = new THREE.Vector3(W / 2, 0, (zFront + zBack) / 2);
  const orbit = new OrbitControls(dollCam, renderer.domElement);
  orbit.target.copy(centerDoll);
  orbit.enableDamping = true;
  orbit.maxPolarAngle = Math.PI * 0.49;
  orbit.enabled = false;
  const span = Math.max(W, zBack - zFront);
  dollCam.position.set(W / 2 + span * 0.2, span * 0.95, zBack + span * 0.35);
  orbit.update();

  const input = { f: 0, b: 0, l: 0, r: 0, look: { x: 0, y: 0 } };
  const env = { minX: -0.3, maxX: W + 0.3, minZ: zFront - (balcony ? 0 : 0.3), maxZ: zBack + 0.3 };

  function tryMove(nx: number, nz: number) {
    const probe = 0.28;
    const testX = new THREE.Box3(new THREE.Vector3(nx - probe, 0.2, camera.position.z - probe), new THREE.Vector3(nx + probe, 2.2, camera.position.z + probe));
    if (nx > env.minX && nx < env.maxX && !colliders.some((b) => b.intersectsBox(testX))) camera.position.x = nx;
    const testZ = new THREE.Box3(new THREE.Vector3(camera.position.x - probe, 0.2, nz - probe), new THREE.Vector3(camera.position.x + probe, 2.2, nz + probe));
    if (nz > env.minZ && nz < env.maxZ && !colliders.some((b) => b.intersectsBox(testZ))) camera.position.z = nz;
  }

  // pointer look (drag) in FP
  let dragging = false, px = 0, py = 0;
  const dom = renderer.domElement;
  const onDown = (e: PointerEvent) => { if (mode !== 'fp') return; dragging = true; px = e.clientX; py = e.clientY; dom.setPointerCapture(e.pointerId); };
  const onMove = (e: PointerEvent) => {
    if (!dragging || mode !== 'fp') return;
    yawPitch.yaw -= (e.clientX - px) * 0.0045;
    yawPitch.pitch = Math.max(-1.2, Math.min(1.0, yawPitch.pitch - (e.clientY - py) * 0.0045));
    px = e.clientX; py = e.clientY;
  };
  const onUp = () => { dragging = false; };
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const keys: Record<string, boolean> = {};
  const kd = (e: KeyboardEvent) => { keys[e.key.toLowerCase()] = true; };
  const ku = (e: KeyboardEvent) => { keys[e.key.toLowerCase()] = false; };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    dollCam.aspect = w / h; dollCam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const clock = new THREE.Clock();
  let disposed = false;
  let raf = 0;
  function loop() {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (mode === 'fp') {
      // look from keys + joystick
      yawPitch.yaw -= input.look.x * dt * 1.8;
      yawPitch.pitch = Math.max(-1.2, Math.min(1.0, yawPitch.pitch - input.look.y * dt * 1.4));
      const speed = (keys['shift'] ? 3.4 : 2.0) * dt;
      let mf = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0) + input.f - input.b;
      let ml = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0) + input.r - input.l;
      mf = Math.max(-1, Math.min(1, mf)); ml = Math.max(-1, Math.min(1, ml));
      const sinY = Math.sin(yawPitch.yaw), cosY = Math.cos(yawPitch.yaw);
      const fx = -sinY, fz = -cosY;
      const nx = camera.position.x + (fx * mf + cosY * ml) * speed;
      const nz = camera.position.z + (fz * mf - sinY * ml) * speed;
      if (mf || ml) tryMove(nx, nz);
      camera.position.y = EYE;
      const dir = new THREE.Vector3(-Math.sin(yawPitch.yaw) * Math.cos(yawPitch.pitch), Math.sin(yawPitch.pitch), -Math.cos(yawPitch.yaw) * Math.cos(yawPitch.pitch));
      camera.lookAt(camera.position.clone().add(dir));
      renderer.render(scene, camera);
    } else {
      orbit.update();
      renderer.render(scene, dollCam);
    }
  }
  loop();

  return {
    rooms: roomRefs,
    input,
    resize,
    setMode(m) {
      mode = m;
      orbit.enabled = m === 'doll';
      ceilGroup.visible = m === 'fp';
      scene.background = new THREE.Color(m === 'doll' ? 0xdfe6ec : 0xeef1f4);
    },
    gotoRoom(i) {
      const r = roomRefs[i]; if (!r) return;
      if (mode === 'doll') { setModeInternal('fp'); }
      camera.position.set(r.center.x, EYE, r.center.z);
      // face the room interior
      yawPitch.yaw = r.kind === 'balcony' ? 0 : Math.PI;
    },
    reset() { if (mode === 'fp') resetFp(); else { dollCam.position.set(W / 2 + span * 0.2, span * 0.95, zBack + span * 0.35); orbit.target.copy(centerDoll); orbit.update(); } },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      orbit.dispose();
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
      mats.forEach((m) => m.dispose());
      pmrem.dispose();
      try { renderer.dispose(); renderer.forceContextLoss?.(); } catch { /* noop */ }
      dom.remove();
    },
  };

  function setModeInternal(m: 'fp' | 'doll') { mode = m; orbit.enabled = m === 'doll'; ceilGroup.visible = m === 'fp'; }
}
