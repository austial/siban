// @ts-nocheck — ported from plain JS and typed loosely; its exports are typed at the package boundary. See README (known debt).
import * as THREE from 'three';
import {
  BLOCKS, MASSES, SITE, GROUND_H, PODIUM_H, FLOOR_H, ROOF_Y, BASEMENT_H,
  REFUGE_FLOORS, SKIP_FLOOR, RESIDENTIAL_FLOORS, UNITS, floorBase,
} from '../data/layout';
import { UNIT_TYPES } from '../data/unitTypes';
import { textures as T } from '@austial/city3d';
import { buildSurroundings } from '@austial/city3d';

export const CX = SITE.center.x;
export const CZ = SITE.center.y;
export const W = (px, h, py) => new THREE.Vector3(px - CX, h, py - CZ);

const L1 = GROUND_H; // top of ground floor (podium deck level)
const L2 = GROUND_H + PODIUM_H; // first residential floor base
const CROWN = floorBase(29); // copper-fin crown above the 28th-floor refuge band (brochure renders)
const PARAPET = ROOF_Y + 2.6;

function uvBox(w, h, d, tw, th, yBase = 0, vRef = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [fu, fv] = dims[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      const u = (uv.getX(k) * fu) / tw;
      let v = (uv.getY(k) * fv) / th;
      if (f !== 2 && f !== 3) v += (yBase - vRef) / th;
      uv.setXY(k, u, v);
    }
  }
  return geo;
}

function boxAt(geo, mat, x0, x1, y0, y1, z0, z1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set((x0 + x1) / 2 - CX, (y0 + y1) / 2, (z0 + z1) / 2 - CZ);
  return m;
}

function planBox(mat, x, y, h0, h1, opts = {}) {
  const w = x[1] - x[0], d = y[1] - y[0], h = h1 - h0;
  const geo = opts.tile ? uvBox(w, h, d, opts.tile[0], opts.tile[1], h0, opts.vRef ?? h0) : new THREE.BoxGeometry(w, h, d);
  return boxAt(geo, mat, x[0], x[1], h0, h1, y[0], y[1]);
}

function flat(mat, x, y, h, rotate = true) {
  const geo = new THREE.PlaneGeometry(x[1] - x[0], y[1] - y[0]);
  const m = new THREE.Mesh(geo, mat);
  if (rotate) m.rotation.x = -Math.PI / 2;
  m.position.set((x[0] + x[1]) / 2 - CX, h, (y[0] + y[1]) / 2 - CZ);
  m.receiveShadow = true;
  return m;
}

function setRepeat(t, x, y) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; }

export function buildCampus(renderer) {
  T.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  const root = new THREE.Group();
  const pickables = [];
  const nightMats = []; // { mat, day, night }
  const nightLights = [];
  const animated = [];
  const siteSet = new Set();
  const footprintSurface = [];
  const site = (...objs) => { for (const o of objs) { root.add(o); siteSet.add(o); } return objs[0]; };

  const night = (mat, nightI = 1.0, dayI = 0) => { nightMats.push({ mat, day: dayI, night: nightI }); return mat; };

  // ---------- materials ----------
  const fac = T.facadeTextures();
  const facadeMat = night(new THREE.MeshStandardMaterial({
    map: fac.map, roughnessMap: fac.roughnessMap, roughness: 0.85, metalness: 0.05,
    emissive: 0xffffff, emissiveMap: fac.emissiveMap, emissiveIntensity: 0, envMapIntensity: 0.6,
  }), 1.1);
  const cr = T.crownTextures();
  const crownMat = night(new THREE.MeshStandardMaterial({ map: cr.map, roughness: 0.6, metalness: 0.15, emissive: 0xffffff, emissiveMap: cr.emissiveMap, emissiveIntensity: 0 }), 1.0);
  const rt = T.retailTextures();
  const retailMat = night(new THREE.MeshStandardMaterial({ map: rt.map, roughness: 0.25, metalness: 0.35, emissive: 0xffffff, emissiveMap: rt.emissiveMap, emissiveIntensity: 0.05 }), 1.25, 0.05);
  const cl = T.clubTextures();
  const clubMat = night(new THREE.MeshStandardMaterial({ map: cl.map, roughness: 0.35, metalness: 0.3, emissive: 0xffffff, emissiveMap: cl.emissiveMap, emissiveIntensity: 0 }), 1.0);
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.8 });
  const creamDark = new THREE.MeshStandardMaterial({ color: 0xc7b998, roughness: 0.85 });
  const terracotta = new THREE.MeshStandardMaterial({ color: 0x9c4a2b, roughness: 0.7 });
  const charcoal = new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.6, metalness: 0.2 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc4d6, roughness: 0.05, metalness: 0.1, transmission: 0, transparent: true, opacity: 0.35, envMapIntensity: 1.2 });
  const roofMat = new THREE.MeshStandardMaterial({ map: setRepeat(T.pavingTexture('#bdb6aa', '#a59e91'), 8, 8), roughness: 0.95 });
  const pavingMat = new THREE.MeshStandardMaterial({ map: T.pavingTexture('#d4ccbd', '#bdb4a3'), roughness: 0.9 });
  const deckPave = new THREE.MeshStandardMaterial({ map: T.pavingTexture('#cfc5b2', '#b4a990', 256, 4), roughness: 0.9 });
  const lawnMat = new THREE.MeshStandardMaterial({ map: T.lawnTexture(), roughness: 1 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x4d7a35, roughness: 1 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x4a6440, roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ map: T.deckTexture(), roughness: 0.8 });
  const waterMat = new THREE.MeshStandardMaterial({ map: T.waterTexture(), roughness: 0.08, metalness: 0.2, emissive: 0x0c4f63, emissiveIntensity: 0.15 });
  night(waterMat, 0.9, 0.15);
  const granite = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.4 });

  const add = (m, { cast = true, receive = true, pick = false } = {}) => {
    m.castShadow = cast; m.receiveShadow = receive; root.add(m);
    if (pick) pickables.push(m);
    return m;
  };

  // ---------- ground floor podium (retail) ----------
  // Ground plan: shops wrap the north, west and south faces; along the west the
  // shops 06–17 sit behind a covered retail plaza (an arcade ≈ 5 m deep).
  const env = { x: [1.3, 52.8], y: [1.8, 142.3] };
  const ARCADE = { x: [1.3, 6.3], y: [26.9, 121.0] };
  {
    const lobbyMat = clubMat;
    deckPave.map = setRepeat(deckPave.map, (env.x[1] - env.x[0]) / 6, (env.y[1] - env.y[0]) / 6);
    const part = (x, y) => {
      const w = x[1] - x[0], d = y[1] - y[0];
      const m = new THREE.Mesh(uvBox(w, GROUND_H, d, 8, GROUND_H, 0, 0), [lobbyMat, retailMat, deckPave, charcoal, retailMat, retailMat]);
      m.position.copy(W((x[0] + x[1]) / 2, GROUND_H / 2, (y[0] + y[1]) / 2));
      m.userData.kind = 'podium';
      add(m, { pick: true });
    };
    part([ARCADE.x[1], env.x[1]], env.y); // main podium behind the arcade line
    part([env.x[0], ARCADE.x[1]], [env.y[0], ARCADE.y[0]]); // NW corner shop 18
    part([env.x[0], ARCADE.x[1]], [ARCADE.y[1], env.y[1]]); // SW corner shop 05
    // arcade: paved floor and its soffit (the first-floor deck above)
    add(planBox(deckPave, ARCADE.x, ARCADE.y, -0.02, 0.06), { cast: false });
    add(planBox(creamMat, ARCADE.x, ARCADE.y, GROUND_H - 0.5, GROUND_H));
  }

  // ---------- level 1 (clubverse + G+1 retail on the end bars) ----------
  const l1 = [
    { x: BLOCKS.E.x, y: BLOCKS.E.y, mats: [clubMat, clubMat, roofMat, charcoal, clubMat, retailMat] },
    { x: BLOCKS.A.x, y: BLOCKS.A.y, mats: [clubMat, clubMat, roofMat, charcoal, retailMat, clubMat] },
    { x: BLOCKS.C.x, y: BLOCKS.C.y, mats: [clubMat, clubMat, roofMat, charcoal, clubMat, clubMat] },
    { x: [34.0, 52.5], y: [19.6, 124.3], mats: [clubMat, clubMat, roofMat, charcoal, clubMat, clubMat] },
  ];
  for (const b of l1) {
    const w = b.x[1] - b.x[0], d = b.y[1] - b.y[0];
    const geo = uvBox(w, PODIUM_H, d, 6, PODIUM_H, L1, L1);
    const m = new THREE.Mesh(geo, b.mats);
    m.position.copy(W((b.x[0] + b.x[1]) / 2, L1 + PODIUM_H / 2, (b.y[0] + b.y[1]) / 2));
    m.userData.kind = 'podium';
    add(m, { pick: true });
  }
  // podium slab edge at L2
  add(planBox(creamDark, [env.x[0] - 0.3, env.x[1] + 0.3], [env.y[0] - 0.3, env.y[0] + 0.1], L1 - 0.1, L1 + 0.5));
  add(planBox(creamDark, [env.x[0] - 0.3, env.x[1] + 0.3], [env.y[1] - 0.1, env.y[1] + 0.3], L1 - 0.1, L1 + 0.5));
  add(planBox(creamDark, [env.x[0] - 0.3, env.x[0] + 0.1], env.y, L1 - 0.1, L1 + 0.5));

  // ---------- towers ----------
  const masses = [];
  for (const ms of MASSES) {
    const w = ms.x[1] - ms.x[0], d = ms.y[1] - ms.y[0];
    const h = CROWN - L2;
    const geo = uvBox(w, h, d, T.FACADE_TILE.w, T.FACADE_TILE.h, L2, L2);
    const m = new THREE.Mesh(geo, [facadeMat, facadeMat, roofMat, charcoal, facadeMat, facadeMat]);
    m.position.copy(W((ms.x[0] + ms.x[1]) / 2, L2 + h / 2, (ms.y[0] + ms.y[1]) / 2));
    m.userData.kind = 'tower';
    m.userData.mass = ms.id;
    add(m, { pick: true });
    masses.push(m);
    // crown (floors 34–35)
    const cgeo = uvBox(w, ROOF_Y - CROWN, d, 6, 6.3, CROWN, CROWN);
    const c = new THREE.Mesh(cgeo, [crownMat, crownMat, roofMat, charcoal, crownMat, crownMat]);
    c.position.copy(W((ms.x[0] + ms.x[1]) / 2, (CROWN + ROOF_Y) / 2, (ms.y[0] + ms.y[1]) / 2));
    c.userData.kind = 'tower';
    add(c, { pick: true });
    // refuge bands
    for (const f of REFUGE_FLOORS) {
      const y0 = floorBase(f);
      add(planBox(creamMat, [ms.x[0] - 0.35, ms.x[1] + 0.35], [ms.y[0] - 0.35, ms.y[1] + 0.35], y0 - 0.1, y0 + 0.75), { cast: false });
    }
    // skip floor 23: dark sky-lounge band
    const s0 = floorBase(SKIP_FLOOR);
    add(planBox(charcoal, [ms.x[0] - 0.05, ms.x[1] + 0.05], [ms.y[0] - 0.05, ms.y[1] + 0.05], s0 + 0.2, s0 + FLOOR_H - 0.2), { cast: false });
    add(planBox(creamMat, [ms.x[0] - 0.35, ms.x[1] + 0.35], [ms.y[0] - 0.35, ms.y[1] + 0.35], s0 - 0.1, s0 + 0.5), { cast: false });
    add(planBox(creamMat, [ms.x[0] - 0.35, ms.x[1] + 0.35], [ms.y[0] - 0.35, ms.y[1] + 0.35], s0 + FLOOR_H - 0.3, s0 + FLOOR_H + 0.3), { cast: false });
    // band at crown base
    add(planBox(creamMat, [ms.x[0] - 0.4, ms.x[1] + 0.4], [ms.y[0] - 0.4, ms.y[1] + 0.4], CROWN - 0.3, CROWN + 0.4), { cast: false });
  }

  // vertical cream frames + crown fins (instanced)
  {
    const pil = [];
    const fins = [];
    const perim = (ms) => {
      const segs = [];
      segs.push({ a: [ms.x[0], ms.y[0]], b: [ms.x[1], ms.y[0]], n: [0, -1] });
      segs.push({ a: [ms.x[0], ms.y[1]], b: [ms.x[1], ms.y[1]], n: [0, 1] });
      segs.push({ a: [ms.x[0], ms.y[0]], b: [ms.x[0], ms.y[1]], n: [-1, 0] });
      segs.push({ a: [ms.x[1], ms.y[0]], b: [ms.x[1], ms.y[1]], n: [1, 0] });
      return segs;
    };
    const inside = (px, py, self) => MASSES.some((o) => o !== self && px > o.x[0] - 0.2 && px < o.x[1] + 0.2 && py > o.y[0] - 0.2 && py < o.y[1] + 0.2);
    for (const ms of MASSES) {
      for (const s of perim(ms)) {
        const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
        const dir = [(s.b[0] - s.a[0]) / len, (s.b[1] - s.a[1]) / len];
        // pilasters every ~13.5 m incl. corners
        const n = Math.max(1, Math.round(len / 13.5));
        for (let i = 0; i <= n; i++) {
          const t = (i / n) * len;
          const px = s.a[0] + dir[0] * t + s.n[0] * 0.25, py = s.a[1] + dir[1] * t + s.n[1] * 0.25;
          if (inside(px - s.n[0] * 0.5, py - s.n[1] * 0.5, ms)) continue;
          pil.push({ px, py, along: dir, w: 0.9 });
        }
        for (let t = 0.75; t < len; t += 1.5) {
          const px = s.a[0] + dir[0] * t + s.n[0] * 0.3, py = s.a[1] + dir[1] * t + s.n[1] * 0.3;
          if (inside(px - s.n[0] * 0.6, py - s.n[1] * 0.6, ms)) continue;
          fins.push({ px, py, along: dir });
        }
      }
    }
    const pilGeo = new THREE.BoxGeometry(1, 1, 1);
    const pm = new THREE.InstancedMesh(pilGeo, creamMat, pil.length);
    const fm = new THREE.InstancedMesh(pilGeo, terracotta, fins.length);
    const o = new THREE.Object3D();
    pil.forEach((p, i) => {
      o.position.copy(W(p.px, (L2 + CROWN) / 2, p.py));
      o.scale.set(p.along[0] ? p.w : 0.55, CROWN - L2, p.along[0] ? 0.55 : p.w);
      o.updateMatrix(); pm.setMatrixAt(i, o.matrix);
    });
    fins.forEach((p, i) => {
      o.position.copy(W(p.px, (CROWN + PARAPET) / 2, p.py));
      o.scale.set(p.along[0] ? 0.32 : 0.7, PARAPET - CROWN, p.along[0] ? 0.7 : 0.32);
      o.updateMatrix(); fm.setMatrixAt(i, o.matrix);
    });
    pm.castShadow = fm.castShadow = true;
    root.add(pm, fm);
    // parapet top frame
    for (const ms of MASSES) {
      add(planBox(terracotta, [ms.x[0] - 0.7, ms.x[1] + 0.7], [ms.y[0] - 0.7, ms.y[0] - 0.1], PARAPET - 0.4, PARAPET));
      add(planBox(terracotta, [ms.x[0] - 0.7, ms.x[1] + 0.7], [ms.y[1] + 0.1, ms.y[1] + 0.7], PARAPET - 0.4, PARAPET));
      add(planBox(terracotta, [ms.x[0] - 0.7, ms.x[0] - 0.1], ms.y, PARAPET - 0.4, PARAPET));
      add(planBox(terracotta, [ms.x[1] + 0.1, ms.x[1] + 0.7], ms.y, PARAPET - 0.4, PARAPET));
    }
  }

  // ---------- balconies (instanced) ----------
  // Per the brochure plans, every home's balcony is RECESSED inside the
  // building line (an opening in the facade with a glass rail). Only the
  // "extended balcony" homes (odd floors 3–27 & 32/33, certain types) get a
  // balcony that HANGS out of the facade, in front of the recessed one.
  {
    const dimsOf = (txt) => {
      const m = /(\d+\.?\d*)\s*×\s*(\d+\.?\d*)/.exec(txt || '');
      return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
    };
    const recess = [];
    const hang = [];
    for (const u of UNITS) {
      if (u.floor >= 34) continue;
      const b = BLOCKS[u.block];
      const t = UNIT_TYPES[u.typeId];
      if (!t) continue;
      const balc = t.rooms.find(([n]) => /^balcony/i.test(n));
      const extB = t.rooms.find(([n]) => /extended balcony/i.test(n));
      const span = b.axis === 'x' ? u.rect.x : u.rect.y;
      const sw = span[1] - span[0];
      const mid = (span[0] + span[1]) / 2;
      let px, py, nx = 0, ny = 0;
      const along = b.axis === 'x' ? 'x' : 'y';
      if (b.axis === 'x') {
        px = mid;
        if (u.side === 'N') { py = b.y[0]; ny = -1; } else { py = b.y[1]; ny = 1; }
      } else {
        py = mid;
        if (u.side === 'W') { px = b.x[0]; nx = -1; } else { px = b.x[1]; nx = 1; }
      }
      // skip openings that would sit inside another mass (block junctions)
      const cx = px + nx * 0.6, cy = py + ny * 0.6;
      if (MASSES.some((ms) => cx > ms.x[0] && cx < ms.x[1] && cy > ms.y[0] && cy < ms.y[1])) continue;
      const bd = dimsOf(balc?.[1]);
      if (bd) {
        const bw = Math.min(sw - 0.8, Math.max(bd[0], bd[1]));
        if (bw >= 1.4) recess.push({ f: u.floor, px, py, nx, ny, along, bw });
      }
      const ed = dimsOf(extB?.[1]);
      if (ed) {
        const ew = Math.min(sw - 0.4, Math.max(ed[0], ed[1]));
        hang.push({ f: u.floor, px, py, nx, ny, along, bw: ew, D: Math.min(ed[0], ed[1]) });
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const o = new THREE.Object3D();
    const put = (mesh, i, x, y, z, sx, sy, sz) => { o.position.copy(W(x, y, z)); o.scale.set(sx, sy, sz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); };

    // recessed: a dark opening flush with the facade, glass rail and slab edge in it
    const recessMat = new THREE.MeshStandardMaterial({ color: 0x3a3631, roughness: 0.95 });
    const hole = new THREE.InstancedMesh(geo, recessMat, recess.length);
    const rRail = new THREE.InstancedMesh(geo, glass, recess.length);
    const rEdge = new THREE.InstancedMesh(geo, creamMat, recess.length);
    recess.forEach((it, i) => {
      const y = floorBase(it.f);
      const hx = it.along === 'x' ? it.bw : 0.06, hz = it.along === 'x' ? 0.06 : it.bw;
      put(hole, i, it.px + it.nx * 0.05, y + 0.2 + (FLOOR_H - 0.55) / 2, it.py + it.ny * 0.05, hx, FLOOR_H - 0.55, hz);
      put(rRail, i, it.px + it.nx * 0.1, y + 0.18 + 0.5, it.py + it.ny * 0.1, it.along === 'x' ? it.bw : 0.03, 1.0, it.along === 'x' ? 0.03 : it.bw);
      put(rEdge, i, it.px + it.nx * 0.1, y + 0.09, it.py + it.ny * 0.1, it.along === 'x' ? it.bw + 0.1 : 0.08, 0.18, it.along === 'x' ? 0.08 : it.bw + 0.1);
    });
    hole.receiveShadow = true;
    rEdge.castShadow = true;
    hole.userData.kind = 'balcony';
    root.add(hole, rRail, rEdge);
    pickables.push(hole);

    // hanging (extended) balconies: projecting slab, glass rail, planter
    const slab = new THREE.InstancedMesh(geo, creamMat, hang.length);
    const rail = new THREE.InstancedMesh(geo, glass, hang.length);
    const plant = new THREE.InstancedMesh(geo, hedgeMat, hang.length);
    hang.forEach((it, i) => {
      const y = floorBase(it.f);
      const D = it.D + 0.12;
      const ox = it.nx * D / 2, oy = it.ny * D / 2;
      put(slab, i, it.px + ox, y + 0.09, it.py + oy, it.along === 'x' ? it.bw : D, 0.18, it.along === 'x' ? D : it.bw);
      put(rail, i, it.px + it.nx * (D - 0.03), y + 0.65, it.py + it.ny * (D - 0.03), it.along === 'x' ? it.bw : 0.04, 0.95, it.along === 'x' ? 0.04 : it.bw);
      const pw = it.bw * 0.3;
      put(plant, i, it.px + it.nx * (D - 0.3) + (it.along === 'x' ? it.bw * 0.3 : 0), y + 0.45, it.py + it.ny * (D - 0.3) + (it.along === 'y' ? it.bw * 0.3 : 0),
        it.along === 'x' ? pw : 0.35, 0.55, it.along === 'x' ? 0.35 : pw);
    });
    slab.castShadow = true; slab.receiveShadow = true;
    plant.castShadow = true;
    slab.userData.kind = 'balcony';
    root.add(slab, rail, plant);
    pickables.push(slab);
  }

  // ---------- refuge floors (8, 13, 18, 28, 33; skip floor 23) ----------
  // Brochure refuge plans: an open, planted "refuge skywalk" spans each gap
  // between the spine and Blocks E and A on the east side; refuge rooms sit at
  // the east ends of E and A and at both ends of the spine; a third refuge
  // skywalk opens mid-spine where D meets B.
  {
    const truss = T.trussTexture();
    const trussMat = new THREE.MeshStandardMaterial({ map: truss, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6 });
    const deckLawn = new THREE.MeshStandardMaterial({ map: setRepeat(T.lawnTexture(), 2, 3), roughness: 1 });
    const recessDark = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.95 });
    const spans = [{ x: [43.9, 51.0], y: [19.6, 28.5] }, { x: [43.9, 51.0], y: [115.5, 124.3] }];
    for (const f of [...REFUGE_FLOORS, SKIP_FLOOR]) {
      const y0 = floorBase(f);
      for (const s of spans) {
        add(planBox(creamDark, s.x, s.y, y0 - 0.3, y0 + 0.1));
        add(planBox(deckLawn, [s.x[0] + 1.0, s.x[1] - 1.0], [s.y[0] + 0.4, s.y[1] - 0.4], y0 + 0.1, y0 + 0.14), { cast: false });
        add(planBox(woodMat, [s.x[0] + 2.6, s.x[1] - 2.6], [s.y[0], s.y[1]], y0 + 0.1, y0 + 0.16), { cast: false }); // walkway
        for (const [x0, x1] of [[s.x[0], s.x[0] + 0.9], [s.x[1] - 0.9, s.x[1]]]) {
          add(planBox(creamMat, [x0, x1], [s.y[0] + 0.3, s.y[1] - 0.3], y0 + 0.1, y0 + 0.55));
          add(planBox(hedgeMat, [x0 + 0.1, x1 - 0.1], [s.y[0] + 0.4, s.y[1] - 0.4], y0 + 0.55, y0 + 1.15));
        }
        for (const gx of [s.x[0] + 0.02, s.x[1] - 0.06]) {
          add(planBox(glass, [gx, gx + 0.04], s.y, y0 + 0.1, y0 + 1.3), { cast: false });
          add(planBox(charcoal, [gx - 0.02, gx + 0.06], s.y, y0 + 1.3, y0 + 1.36));
        }
        for (const by of [s.y[0] + 2.5, s.y[1] - 3.5]) add(planBox(woodMat, [s.x[0] + 1.2, s.x[0] + 2.4], [by, by + 1], y0 + 0.1, y0 + 0.55));
        // steel truss either side (as in the aerial render)
        for (const sx of [s.x[0] - 0.05, s.x[1] + 0.05]) {
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(s.y[1] - s.y[0], FLOOR_H), trussMat);
          pl.rotation.y = Math.PI / 2;
          pl.position.copy(W(sx, y0 + FLOOR_H / 2, (s.y[0] + s.y[1]) / 2));
          root.add(pl);
        }
        add(planBox(charcoal, [s.x[0] - 0.1, s.x[1] + 0.1], s.y, y0 + FLOOR_H - 0.25, y0 + FLOOR_H)); // top chord
      }
    }
    // refuge rooms and the mid-spine skywalk: open bays on the facade
    // [axis of the face, position of the face, outward sign, from, to, planted?]
    const OPENINGS = [
      ['y', BLOCKS.E.y[1], 1, 43.9, 51.0], ['x', BLOCKS.E.x[1], 1, 15.3, 19.6], // E east-end refuge
      ['y', BLOCKS.D.y[0], -1, 41.7, 50.8], ['x', BLOCKS.D.x[1], 1, 28.5, 38.0], // spine north refuge
      ['x', BLOCKS.D.x[1], 1, 72.3, 77.5, true], // mid-spine refuge skywalk
      ['y', BLOCKS.B.y[1], 1, 41.7, 50.8], ['x', BLOCKS.B.x[1], 1, 106.5, 115.5], // spine south refuge
      ['y', BLOCKS.A.y[0], -1, 43.9, 51.0], ['x', BLOCKS.A.x[1], 1, 124.3, 128.9], // A east-end refuge
    ];
    for (const f of REFUGE_FLOORS) {
      const y0 = floorBase(f);
      for (const [axis, at, out, a, b, green] of OPENINGS) {
        // a layer d0…d1 metres out from the face
        const box = (mat, d0, d1, h0, h1) => {
          const lo = Math.min(at + out * d0, at + out * d1), hi = Math.max(at + out * d0, at + out * d1);
          if (axis === 'x') add(planBox(mat, [lo, hi], [a, b], h0, h1), { cast: false });
          else add(planBox(mat, [a, b], [lo, hi], h0, h1), { cast: false });
        };
        box(recessDark, 0.01, 0.06, y0 + 0.15, y0 + FLOOR_H - 0.35);
        box(glass, 0.12, 0.16, y0 + 0.1, y0 + 1.25);
        box(charcoal, 0.1, 0.18, y0 + 1.25, y0 + 1.31);
        box(creamMat, 0.0, 0.25, y0 - 0.05, y0 + 0.15);
        if (green) box(hedgeMat, 0.06, 0.6, y0 + 0.15, y0 + 0.95);
      }
    }
  }

  // ---------- rooftops ----------
  for (const ms of MASSES) {
    const cx = (ms.x[0] + ms.x[1]) / 2, cy = (ms.y[0] + ms.y[1]) / 2;
    const long = ms.x[1] - ms.x[0] > ms.y[1] - ms.y[0];
    // lift machine rooms
    const rooms = long ? [[cx - 12, cy], [cx + 12, cy]] : [[cx, cy - 25], [cx, cy + 25], [cx, cy]];
    for (const [rx, ry] of rooms) add(planBox(charcoal, [rx - 3.5, rx + 3.5], [ry - 3, ry + 3], ROOF_Y, ROOF_Y + 4.2));
    // gardens & decks
    const gw = long ? 8 : 6, gd = long ? 5 : 9;
    const gardens = long ? [[cx - 22, cy], [cx, cy], [cx + 22, cy]] : [[cx, cy - 36], [cx, cy - 12], [cx, cy + 12], [cx, cy + 36]];
    for (const [gx, gy] of gardens) {
      if (gx - gw < ms.x[0] || gx + gw > ms.x[1] || gy - gd < ms.y[0] || gy + gd > ms.y[1]) continue;
      add(planBox(lawnMat, [gx - gw, gx + gw], [gy - gd, gy + gd], ROOF_Y, ROOF_Y + 0.25), { cast: false });
      add(planBox(woodMat, [gx - gw, gx - gw + 3], [gy - gd, gy + gd], ROOF_Y, ROOF_Y + 0.3), { cast: false });
      // pergola over the deck, planter edging round the lawn (aerial render)
      for (const py of [gy - gd + 0.3, gy + gd - 0.5]) for (const px of [gx - gw + 0.2, gx - gw + 2.6]) add(planBox(woodMat, [px, px + 0.2], [py, py + 0.2], ROOF_Y, ROOF_Y + 2.7));
      // two beams run along the posts, and the slats sit on them
      for (const px of [gx - gw + 0.2, gx - gw + 2.6]) add(planBox(woodMat, [px, px + 0.2], [gy - gd + 0.2, gy + gd - 0.2], ROOF_Y + 2.7, ROOF_Y + 2.92));
      for (let py = gy - gd + 0.2; py < gy + gd; py += 0.6) add(planBox(woodMat, [gx - gw, gx - gw + 3], [py, py + 0.12], ROOF_Y + 2.92, ROOF_Y + 3.07));
      add(planBox(hedgeMat, [gx - gw + 3, gx + gw], [gy - gd, gy - gd + 0.6], ROOF_Y + 0.25, ROOF_Y + 0.85));
      add(planBox(hedgeMat, [gx - gw + 3, gx + gw], [gy + gd - 0.6, gy + gd], ROOF_Y + 0.25, ROOF_Y + 0.85));
    }
  }

  // ---------- Siban brand logo on the crown (the real wordmark) ----------
  {
    const st = new THREE.TextureLoader().load('/img/logo-sign-white.png');
    st.colorSpace = THREE.SRGBColorSpace;
    st.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const sm = night(
      new THREE.MeshStandardMaterial({ map: st, transparent: true, alphaTest: 0.25, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.18, roughness: 0.4, side: THREE.DoubleSide }),
      1.8,
      0.18,
    );
    const SW = 15, SH = SW * (502 / 1780); // keep the logo's aspect ratio
    const sign = (px, py, ry) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), sm);
      p.position.copy(W(px, ROOF_Y - 1.2, py)); p.rotation.y = ry; root.add(p);
    };
    // the wordmark on top of a lift machine room on each block, readable from the air
    for (const ms of MASSES) {
      const cx = (ms.x[0] + ms.x[1]) / 2, cy = (ms.y[0] + ms.y[1]) / 2;
      const long = ms.x[1] - ms.x[0] > ms.y[1] - ms.y[0];
      const [rx, ry] = long ? [cx - 12, cy] : [cx, cy];
      const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 6 * (502 / 1780)), sm);
      p.rotation.x = -Math.PI / 2;
      if (!long) p.rotation.z = Math.PI / 2;
      p.position.copy(W(rx, ROOF_Y + 4.23, ry));
      root.add(p);
    }
    // mounted on the copper fins, whose fronts stand 0.65 m off the facade
    const FIN = 0.68;
    sign(27, BLOCKS.A.y[1] + FIN, 0); // south face of A
    sign(27, BLOCKS.E.y[0] - FIN, Math.PI); // north face of E
    sign(BLOCKS.D.x[1] + FIN, 72, Math.PI / 2); // east face of spine
  }

  // ---------- podium deck amenities (level 1 roof of ground floor) ----------
  const deckY = L1 + 0.02;
  // party lawn (oval)
  {
    const g = new THREE.CircleGeometry(1, 64);
    const lm = new THREE.MeshStandardMaterial({ map: setRepeat(T.lawnTexture(), 3, 3), roughness: 1 });
    const m = new THREE.Mesh(g, lm);
    m.rotation.x = -Math.PI / 2; m.scale.set(14, 17.5, 1);
    m.position.copy(W(18, deckY + 0.03, 42)); m.receiveShadow = true; root.add(m);
    // lawn surround
    root.add(flat(new THREE.MeshStandardMaterial({ map: setRepeat(T.lawnTexture(), 6, 8), roughness: 1 }), [2.5, 33.5], [21, 61.5], deckY + 0.01));
    // seating & BBQ along west edge
    for (let y = 26; y < 60; y += 6) add(planBox(woodMat, [2.6, 4.4], [y, y + 3], deckY, deckY + 0.5));
  }
  // natural cooling towers (terracotta lattice, twisted)
  {
    const slats = [];
    const towers = [[23, 23.2], [26.2, 23.2], [29.4, 23.2], [32.6, 23.2]];
    const layers = 26, H = 9.5, R = 1.25;
    for (const [tx, ty] of towers) {
      for (let l = 0; l < layers; l++) {
        const a = (l / layers) * Math.PI * 0.6;
        const y = deckY + (l / layers) * H + 0.2;
        for (let k = 0; k < 4; k++) {
          const ang = a + (k * Math.PI) / 2;
          slats.push({ x: tx + Math.cos(ang) * R, y, z: ty + Math.sin(ang) * R, rot: -ang + Math.PI / 2 });
        }
      }
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 0.14, 0.14), terracotta, slats.length);
    const o = new THREE.Object3D();
    slats.forEach((s, i) => { o.position.copy(W(s.x, s.y, s.z)); o.rotation.set(0, s.rot, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; root.add(im);
  }
  // pool + deck
  {
    root.add(flat(woodMat, [5.5, 33.5], [82.5, 98.5], deckY + 0.02));
    add(planBox(granite, [7.4, 30.6], [85.6, 95.4], deckY, deckY + 0.45));
    const water = flat(waterMat, [8, 30], [86.2, 94.8], deckY + 0.47);
    water.material.map = setRepeat(waterMat.map, 3, 1.2);
    root.add(water);
    add(planBox(granite, [2.2, 6.8], [84, 89], deckY, deckY + 0.4));
    root.add(flat(waterMat, [2.6, 6.4], [84.4, 88.6], deckY + 0.42));
    // loungers
    for (let x = 9; x < 30; x += 2.6) add(planBox(creamMat, [x, x + 0.8], [96, 97.9], deckY, deckY + 0.35));
    // cabanas
    for (let x = 6; x < 33; x += 6) {
      add(planBox(creamMat, [x, x + 3], [82.8, 84.8], deckY + 2.6, deckY + 2.8));
      add(planBox(charcoal, [x, x + 0.15], [82.8, 82.95], deckY, deckY + 2.6));
      add(planBox(charcoal, [x + 2.85, x + 3], [82.8, 82.95], deckY, deckY + 2.6));
    }
  }
  // kids zone, mini golf, reflexology, outdoor gym
  {
    const rubber = new THREE.MeshStandardMaterial({ color: 0x3b7fb6, roughness: 0.9 });
    const rubber2 = new THREE.MeshStandardMaterial({ color: 0x6aa84f, roughness: 0.9 });
    root.add(flat(rubber, [6, 19], [100, 108], deckY + 0.03));
    root.add(flat(rubber2, [20, 32], [100, 107], deckY + 0.03));
    const play = [0xf2c14e, 0xe25d4c, 0x6c5ce7, 0x00b894];
    for (let i = 0; i < 8; i++) {
      const c = new THREE.MeshStandardMaterial({ color: play[i % 4], roughness: 0.6 });
      const x = 7 + (i % 4) * 3, y = 101 + Math.floor(i / 4) * 3.5;
      add(planBox(c, [x, x + 1.2], [y, y + 1.2], deckY, deckY + 1 + (i % 3) * 0.6));
    }
    root.add(flat(new THREE.MeshStandardMaterial({ map: setRepeat(T.lawnTexture(), 4, 2), roughness: 1 }), [3, 33.5], [109, 123.5], deckY + 0.01));
    // winding path
    const path = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.9 });
    for (let i = 0; i < 14; i++) {
      const x = 4 + i * 2.1, y = 115 + Math.sin(i * 0.7) * 4;
      root.add(flat(path, [x, x + 2.4], [y - 0.8, y + 0.8], deckY + 0.04));
    }
    // decks around C-arm
    root.add(flat(deckPave, [1.3, 34], [61.5, 63], deckY + 0.02));
    root.add(flat(deckPave, [1.3, 34], [81, 82.5], deckY + 0.02));
  }
  // Second-floor amenities (brochure "2 Floor Plan": 07 pickleball court, 05 box
  // cricket pitch). They sit on the roof of the double-height entrance foyers
  // (ground plan 28) between the spine and Blocks E and A, one level above the
  // first-floor lawn and pool deck. Footprints measured off that plan.
  {
    const COURTS = [
      { tex: 'pickleball', x: [35.2, 51.0], y: [22.3, 27.0] },
      { tex: 'cricket', x: [34.3, 52.1], y: [117.2, 122.7] },
    ];
    const net = new THREE.MeshStandardMaterial({ color: 0x2b2f34, transparent: true, opacity: 0.25, roughness: 0.6, side: THREE.DoubleSide });
    for (const c of COURTS) {
      const m = new THREE.MeshStandardMaterial({ map: T.courtTexture(c.tex), roughness: 0.8 });
      root.add(flat(m, c.x, c.y, L2 + 0.03));
      // net cage just outside the playing surface
      const x = [c.x[0] - 0.25, c.x[1] + 0.25], y = [c.y[0] - 0.25, c.y[1] + 0.25], h = 4.5;
      add(planBox(net, x, [y[0], y[0] + 0.05], L2, L2 + h), { cast: false });
      add(planBox(net, x, [y[1] - 0.05, y[1]], L2, L2 + h), { cast: false });
      add(planBox(net, [x[0], x[0] + 0.05], y, L2, L2 + h), { cast: false });
      add(planBox(net, [x[1] - 0.05, x[1]], y, L2, L2 + h), { cast: false });
      for (const px of [x[0], x[1]]) for (const py of [y[0], y[1]]) add(planBox(charcoal, [px - 0.06, px + 0.06], [py - 0.06, py + 0.06], L2, L2 + h));
    }
  }


  // ---------- site: the actual plot (Plot 46 K & L) ----------
  // The plot outline comes from OpenStreetMap; in this (plan-aligned) frame it is
  // ≈ 85.6 m × 131.4 m centred on SITE.center (the plot centre, not the envelope centre).
  // Plan x = PX0 … PX1, y = PY0 … PY1.
  const PX0 = CX - 42.8, PX1 = CX + 42.8, PY0 = CZ - 65.7, PY1 = CZ + 65.7;
  const groundTex = T.grassTexture();
  groundTex.repeat.set(260, 260);
  const grass = new THREE.MeshStandardMaterial({ map: groundTex, color: 0xd9d0ad, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true;
  ground.userData.kind = 'ground';
  site(ground);

  const sitePave = new THREE.MeshStandardMaterial({ map: setRepeat(T.pavingTexture('#cfc7b8', '#b9b0a0', 256, 4), 22, 36), roughness: 0.95 });
  footprintSurface.push(site(flat(sitePave, [PX0, PX1], [Math.min(PY0, 0.5), Math.max(PY1, 143.5)], 0.05)));
  // landscaped edges along the west and east boundaries
  footprintSurface.push(site(flat(greenMat, [PX0, PX0 + 5], [PY0, PY1], 0.08)));
  footprintSurface.push(site(flat(greenMat, [PX1 - 2.6, PX1], [PY0, PY1], 0.08)));
  {
    const hedge = new THREE.MeshStandardMaterial({ color: 0x4a6a3a, roughness: 1 });
    footprintSurface.push(site(planBox(hedge, [PX0 + 0.2, PX0 + 1.2], [PY0, PY1], 0, 1.3)));
    footprintSurface.push(site(planBox(hedge, [PX1 - 1.2, PX1 - 0.2], [PY0, PY1], 0, 1.3)));
  }
  // internal 18 m driveway along the east side (from the site plan)
  {
    const t = T.roadTexture(2);
    t.repeat.set(1, 142 / 12);
    footprintSurface.push(site(flat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }), [56, 66], [0.5, 143.5], 0.09)));
  }

  // ---------- entrances, ramps and gates (ground floor plan) ----------
  {
    const trav = new THREE.MeshStandardMaterial({ map: setRepeat(T.travertineTexture(), 1, 3), roughness: 0.7 });
    const timber = new THREE.MeshStandardMaterial({ map: setRepeat(T.timberTexture(), 2, 1), roughness: 0.6 });
    const lobbyGlass = night(new THREE.MeshStandardMaterial({ color: 0xa9c4cc, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.62, emissive: 0xffd9a0, emissiveIntensity: 0.25 }), 1.3, 0.25);
    const downlight = night(new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd8a0, emissiveIntensity: 0.3 }), 2.2, 0.3);
    const dark = new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 1 });
    const hazard = new THREE.MeshStandardMaterial({ map: setRepeat(T.hazardTexture(), 4, 1), roughness: 0.6 });
    const plate = (tx, w, h, x, y, z, ry) => {
      const t = tx;
      const m = night(new THREE.MeshStandardMaterial({ map: t.map, emissive: 0xffffff, emissiveMap: t.emissiveMap, emissiveIntensity: 0.25, roughness: 0.5 }), 1.4, 0.25);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.copy(W(x, y, z)); p.rotation.y = ry; root.add(p);
      return p;
    };
    const X = env.x[1]; // east face of the podium, on the 10 m driveway

    // block lobbies: "Double height entrance foyer" (28) for each block, entered
    // from the east driveway — glazed double-height lobby, lit timber panel with
    // the block letter above, travertine portal, canopy, planters (brochure render)
    const LOBBIES = [['E', 23.7], ['D', 45.4], ['C', 70.6], ['B', 99.0], ['A', 120.6]];
    for (const [letter, ly] of LOBBIES) {
      add(planBox(trav, [X, X + 0.8], [ly - 4.0, ly - 3.2], 0, L2 - 0.2));
      add(planBox(trav, [X, X + 0.8], [ly + 3.2, ly + 4.0], 0, L2 - 0.2));
      add(planBox(lobbyGlass, [X, X + 0.12], [ly - 3.2, ly + 3.2], 0.15, GROUND_H - 0.2), { cast: false });
      for (let k = 0; k <= 6; k++) add(planBox(charcoal, [X + 0.1, X + 0.16], [ly - 3.2 + k * 1.066 - 0.03, ly - 3.2 + k * 1.066 + 0.03], 0.15, GROUND_H - 0.2));
      add(planBox(charcoal, [X + 0.1, X + 0.16], [ly - 3.2, ly + 3.2], 2.85, 2.95));
      add(planBox(timber, [X, X + 0.3], [ly - 3.2, ly + 3.2], GROUND_H - 0.2, L2 - 0.2));
      plate(T.blockLetterTexture(letter), 1.8, 1.8, X + 0.31, (GROUND_H + L2) / 2 - 0.1, ly, Math.PI / 2);
      // canopy over the drop-off, with downlights
      add(planBox(charcoal, [X, X + 4.6], [ly - 3.6, ly + 3.6], 4.3, 4.55));
      add(planBox(downlight, [X + 0.4, X + 4.2], [ly - 3.2, ly + 3.2], 4.27, 4.3), { cast: false });
      for (const py of [ly - 3.5, ly + 3.3]) add(planBox(charcoal, [X + 4.3, X + 4.5], [py, py + 0.2], 0, 4.3));
      add(planBox(trav, [X, 56], [ly - 5, ly + 5], 0.02, 0.12), { cast: false });
      for (const py of [ly - 5.6, ly + 4.4]) {
        add(planBox(creamDark, [X + 0.9, X + 2.4], [py, py + 1.2], 0, 0.7));
        add(planBox(hedgeMat, [X + 1.0, X + 2.3], [py + 0.1, py + 1.1], 0.7, 1.25));
      }
    }

    // basement ramps (5 m wide): exit to the north of lobby D, entry north of lobby A
    const RAMPS = [['EXIT', 32.3, 37.4], ['ENTRY · BASEMENT', 107.1, 112.1]];
    for (const [label, y0, y1] of RAMPS) {
      add(planBox(dark, [X - 0.6, X + 0.02], [y0, y1], 0, 3.6), { cast: false });
      add(planBox(hazard, [X, X + 0.08], [y0 - 0.3, y1 + 0.3], 3.6, 3.9));
      add(planBox(hazard, [X, X + 0.08], [y0 - 0.3, y0], 0, 3.6));
      add(planBox(hazard, [X, X + 0.08], [y1, y1 + 0.3], 0, 3.6));
      add(planBox(charcoal, [X, 56], [y0, y1], 0.02, 0.1), { cast: false });
      plate(T.plateSignTexture(label), 4.2, 1.05, X + 0.1, 4.5, (y0 + y1) / 2, Math.PI / 2);
      add(planBox(creamDark, [X + 0.5, X + 0.8], [y1 + 0.35, y1 + 0.65], 0, 1.15));
      add(planBox(hazard, [X + 0.6, X + 0.7], [y0 + 0.2, y1 + 0.5], 1.0, 1.1));
    }

    // site gates on the driveway: EXIT at the north-east corner, ENTRY at the south-east
    for (const [label, gy] of [['EXIT', 1.2], ['ENTRY', 142.8]]) {
      for (const gx of [55.4, 66.6]) add(planBox(trav, [gx - 0.5, gx + 0.5], [gy - 0.5, gy + 0.5], 0, 3.4));
      add(planBox(charcoal, [55.2, 66.8], [gy - 0.25, gy + 0.25], 3.4, 4.1));
      plate(T.plateSignTexture(label, { fg: '#ffffff' }), 3.6, 0.6, 61, 3.75, gy + (gy > 72 ? 0.27 : -0.27), gy > 72 ? 0 : Math.PI);
      add(planBox(hazard, [56, 66], [gy - 0.05, gy + 0.05], 1.0, 1.1));
    }
    // security cabin at the entry gate
    add(planBox(creamDark, [67.3, 70.5], [139.0, 142.0], 0, 2.9));
    add(planBox(lobbyGlass, [67.25, 67.35], [139.4, 141.6], 0.9, 2.4), { cast: false });
    add(planBox(charcoal, [67.0, 70.8], [138.7, 142.3], 2.9, 3.1));
  }

  // ---------- shop fronts and fascia signs (ground plan shops 01–22) ----------
  // Names follow the brochure's retail renders (artist's impressions); the rest
  // are shop types. Actual tenants are not confirmed.
  {
    const trav = new THREE.MeshStandardMaterial({ map: setRepeat(T.travertineTexture(), 1, 2), roughness: 0.7 });
    const fascia = new THREE.MeshStandardMaterial({ color: 0x4f525a, roughness: 0.55, metalness: 0.2 });
    const timber = new THREE.MeshStandardMaterial({ map: setRepeat(T.timberTexture(), 1, 2), roughness: 0.6 });
    const SHOPS = {
      west: [[1.8, 26.4, 'Original Brands'], [26.9, 35.0, 'APPLE'], [35.0, 42.8, 'ZARA'], [42.8, 50.7, 'Dark Cafe'], [50.7, 58.5, 'Medical Store'],
        [58.5, 65.3, 'McCafé'], [65.3, 73.1, 'LACOSTE'], [73.1, 82.9, 'PIZZA HUT'], [82.9, 89.6, 'Supermart'], [89.6, 97.4, 'Bakery'],
        [97.4, 105.3, 'Salon'], [105.3, 113.1, 'Bookstore'], [113.1, 121.0, 'Electronics'], [121.0, 142.3, 'ADIDAS']],
      north: [[1.3, 12.7, 'Original Brands'], [12.7, 19.1, 'Optician'], [19.1, 32.4, 'Fashion Studio'], [32.4, 39.1, 'Florist'], [39.1, 52.8, 'Bank · ATM']],
      south: [[1.3, 14.5, 'ADIDAS'], [14.5, 20.9, 'NESCAFÉ'], [20.9, 34.2, 'Café Bar'], [34.2, 40.9, 'Kids Store'], [40.9, 52.8, 'Fitness Store']],
    };
    const signMats = new Map();
    const signMat = (name) => {
      if (!signMats.has(name)) {
        const t = T.shopSignTexture(name);
        signMats.set(name, night(new THREE.MeshStandardMaterial({ map: t.map, emissive: 0xffffff, emissiveMap: t.emissiveMap, emissiveIntensity: 0.1, roughness: 0.5 }), 1.2, 0.1));
      }
      return signMats.get(name);
    };
    const FY0 = GROUND_H - 1.45, FY1 = GROUND_H - 0.45; // fascia band
    // face: the line it sits on, which way is out, and whether shops run along x or y
    const faces = [
      { key: 'west', line: env.x[0], out: -1, axis: 'y' },
      { key: 'north', line: env.y[0], out: -1, axis: 'x' },
      { key: 'south', line: env.y[1], out: 1, axis: 'x' },
    ];
    for (const f of faces) {
      for (const [a, b, name] of SHOPS[f.key]) {
        const len = b - a, mid = (a + b) / 2;
        const o0 = f.line, o1 = f.line + f.out * 0.35;
        const lo = Math.min(o0, o1), hi = Math.max(o0, o1);
        if (f.axis === 'y') add(planBox(fascia, [lo, hi], [a + 0.05, b - 0.05], FY0, FY1));
        else add(planBox(fascia, [a + 0.05, b - 0.05], [lo, hi], FY0, FY1));
        const sw = Math.min(len - 1.2, 6.4), sh = sw * (96 / 512);
        const p = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), signMat(name));
        const face = f.line + f.out * 0.36;
        if (f.axis === 'y') { p.position.copy(W(face, (FY0 + FY1) / 2, mid)); p.rotation.y = -Math.PI / 2; }
        else { p.position.copy(W(mid, (FY0 + FY1) / 2, face)); p.rotation.y = f.out > 0 ? 0 : Math.PI; }
        root.add(p);
        // travertine pier at every shop boundary
        for (const e of [a, b]) {
          const q0 = f.line, q1 = f.line + f.out * 0.5;
          const pl = Math.min(q0, q1), ph = Math.max(q0, q1);
          if (f.axis === 'y') add(planBox(trav, [pl, ph], [e - 0.45, e + 0.45], 0, GROUND_H));
          else add(planBox(trav, [e - 0.45, e + 0.45], [pl, ph], 0, GROUND_H));
        }
      }
    }
    // timber-clad corner returns and the "siban" sign boxes at the retail corners (retail render)
    const st = new THREE.TextureLoader().load('/img/logo-sign-white.png');
    st.colorSpace = THREE.SRGBColorSpace;
    const logoMat = night(new THREE.MeshStandardMaterial({ map: st, transparent: true, alphaTest: 0.25, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.2, roughness: 0.4 }), 1.6, 0.2);
    for (const [cy, out] of [[env.y[0], -1], [env.y[1], 1]]) {
      const y0 = Math.min(cy, cy + out * 0.6), y1 = Math.max(cy, cy + out * 0.6);
      add(planBox(charcoal, [env.x[0] - 0.4, env.x[0] + 9], [y0, y1], GROUND_H - 0.45, GROUND_H + 1.5));
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 6.5 * (502 / 1780)), logoMat);
      lp.position.copy(W(env.x[0] + 4.3, GROUND_H + 0.55, cy + out * 0.62)); lp.rotation.y = out > 0 ? 0 : Math.PI; root.add(lp);
      add(planBox(timber, [env.x[0] - 0.5, env.x[0] + 0.3], [cy - 2.5, cy + 2.5], 0, GROUND_H));
    }
    // planters with trailing greenery along the first-floor deck edge above the shops
    add(planBox(creamMat, [env.x[0], env.x[0] + 0.25], [ARCADE.y[0], ARCADE.y[1]], GROUND_H, GROUND_H + 0.55));
    add(planBox(hedgeMat, [env.x[0] + 0.25, env.x[0] + 1.25], [ARCADE.y[0], ARCADE.y[1]], GROUND_H, GROUND_H + 0.95));
    add(planBox(hedgeMat, [env.x[0] - 0.05, env.x[0] + 0.3], [ARCADE.y[0], ARCADE.y[1]], GROUND_H - 0.9, GROUND_H + 0.2), { cast: false });
  }

  // ---------- trees inside the plot + podium deck planting ----------
  {
    const trees = [];
    const palms = [];
    const r = mulberry(11);
    for (let y = PY0 + 4; y < PY1 - 2; y += 9) trees.push([PX0 + 3.2, y]);
    for (let y = PY0 + 6; y < PY1 - 2; y += 11) trees.push([PX1 - 1.4 + (r() - 0.5) * 0.4, y]);
    // podium deck palms & trees
    for (let y = 24; y < 60; y += 7) palms.push([32.6, y, L1]);
    for (let x = 6; x < 33; x += 6.5) palms.push([x, 99.3, L1]);
    for (let i = 0; i < 9; i++) trees.push([5 + r() * 27, 110 + r() * 12, L1]);
    for (const p of [[3, 64.5], [3, 79.5], [33, 62.3], [33, 81.8], [4, 22.5], [4, 60]]) palms.push([p[0], p[1], L1]);
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1, 6);
    const crownGeo = new THREE.IcosahedronGeometry(1, 1);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const plant = (roundList, palmList) => {
      const all = roundList.length + palmList.length;
      const tr = new THREE.InstancedMesh(trunkGeo, trunkMat, all);
      const cr2 = new THREE.InstancedMesh(crownGeo, leafMat, all);
      const o = new THREE.Object3D();
      const col = new THREE.Color();
      let i = 0;
      for (const [x, y, base = 0] of roundList) {
        const s = 0.8 + r() * 0.7;
        o.position.copy(W(x, base + 1.6 * s, y)); o.scale.set(s, 3.2 * s, s); o.rotation.set(0, 0, 0); o.updateMatrix(); tr.setMatrixAt(i, o.matrix);
        o.position.copy(W(x, base + 4.2 * s, y)); o.scale.set(2.6 * s, 2.3 * s, 2.6 * s); o.rotation.set(0, r() * 6, 0); o.updateMatrix(); cr2.setMatrixAt(i, o.matrix);
        col.setHSL(0.24 + r() * 0.07, 0.4 + r() * 0.2, 0.25 + r() * 0.1); cr2.setColorAt(i, col);
        i++;
      }
      for (const [x, y, base = 0] of palmList) {
        const s = 0.9 + r() * 0.4;
        o.position.copy(W(x, base + 3 * s, y)); o.scale.set(0.7 * s, 6 * s, 0.7 * s); o.rotation.set(0, 0, 0); o.updateMatrix(); tr.setMatrixAt(i, o.matrix);
        o.position.copy(W(x, base + 6.2 * s, y)); o.scale.set(2.8 * s, 0.8 * s, 2.8 * s); o.rotation.set(0, r() * 6, 0); o.updateMatrix(); cr2.setMatrixAt(i, o.matrix);
        col.setHSL(0.27, 0.45, 0.3); cr2.setColorAt(i, col);
        i++;
      }
      tr.castShadow = cr2.castShadow = true;
      return [tr, cr2];
    };
    const deckRound = trees.filter((t) => t[2] != null);
    const siteRound = trees.filter((t) => t[2] == null);
    const sitePlants = plant(siteRound, []);
    site(...sitePlants);
    footprintSurface.push(...sitePlants);
    root.add(...plant(deckRound, palms));
  }

  // ---------- driveway street lights ----------
  {
    const pts = [];
    for (let y = 4; y < 143; y += 20) pts.push([55.6, y]);
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 9, 6), charcoal, pts.length);
    const lampMat = night(new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd28a, emissiveIntensity: 0 }), 3.0, 0);
    const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), lampMat, pts.length);
    const o = new THREE.Object3D();
    pts.forEach(([x, y], i) => {
      o.position.copy(W(x, 4.5, y)); o.scale.set(1, 1, 1); o.updateMatrix(); pole.setMatrixAt(i, o.matrix);
      o.position.copy(W(x, 9, y)); o.updateMatrix(); lamp.setMatrixAt(i, o.matrix);
    });
    site(pole, lamp);
    footprintSurface.push(pole, lamp);
  }

  // ---------- basements (hidden until toggled) ----------
  const basements = new THREE.Group();
  {
    const pk = T.parkingTexture();
    for (let b = 1; b <= 4; b++) {
      const y = -BASEMENT_H * b;
      const t = pk.clone(); t.needsUpdate = true; t.repeat.set(4, 12);
      const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 });
      const slab = planBox(mat, [env.x[0], env.x[1]], [env.y[0], env.y[1]], y - 0.25, y);
      slab.material = [creamDark, creamDark, mat, creamDark, creamDark, creamDark];
      slab.userData.kind = 'basement'; slab.userData.level = `B${b}`;
      basements.add(slab);
      pickables.push(slab);
      // columns
      const cols = [];
      for (let x = env.x[0] + 4; x < env.x[1]; x += 8.4) for (let z = env.y[0] + 4; z < env.y[1]; z += 8.4) cols.push([x, z]);
      const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, BASEMENT_H, 0.6), creamDark, cols.length);
      const o = new THREE.Object3D();
      cols.forEach(([x, z], i) => { o.position.copy(W(x, y + BASEMENT_H / 2, z)); o.updateMatrix(); cm.setMatrixAt(i, o.matrix); });
      basements.add(cm);
      // a few parked cars
      const parked = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 1.3, 4.2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.5 }), 60);
      const r = mulberry(20 + b);
      const col = new THREE.Color();
      for (let i = 0; i < 60; i++) {
        o.position.copy(W(env.x[0] + 3 + r() * 46, y + 0.65, env.y[0] + 4 + r() * 132)); o.updateMatrix(); parked.setMatrixAt(i, o.matrix);
        col.setHSL(r(), 0.3, 0.3 + r() * 0.4); parked.setColorAt(i, col);
      }
      basements.add(parked);
    }
    basements.visible = false;
    basements.userData.belowGround = true; // the four basement levels are meant to be under the ground
    root.add(basements);
  }

  // ghost massing shown in basement (cut-away) mode
  const ghost = new THREE.Group();
  {
    const gm = new THREE.MeshBasicMaterial({ color: 0x9fd8ef, transparent: true, opacity: 0.08, depthWrite: false });
    const em = new THREE.LineBasicMaterial({ color: 0x7cc8ea, transparent: true, opacity: 0.45 });
    const addGhost = (x, y, h0, h1) => {
      const b = planBox(gm, x, y, h0, h1);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), em);
      e.position.copy(b.position);
      ghost.add(b, e);
    };
    addGhost(env.x, env.y, 0, L2);
    for (const ms of MASSES) addGhost(ms.x, ms.y, L2, PARAPET);
    ghost.visible = false;
    root.add(ghost);
    siteSet.add(ghost);
  }

  // floor-plate outlines, shown with the ghost massing in the structural views
  const floorLines = new THREE.Group();
  {
    const pts = [];
    const ring = (x, y, h) => {
      const c = [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]];
      for (let i = 0; i < 4; i++) {
        const a = c[i], b = c[(i + 1) % 4];
        pts.push(a[0] - CX, h, a[1] - CZ, b[0] - CX, h, b[1] - CZ);
      }
    };
    for (const ms of MASSES) {
      for (let f = 2; f <= 35; f++) ring(ms.x, ms.y, floorBase(f));
      ring(ms.x, ms.y, ROOF_Y);
    }
    ring(env.x, env.y, L1);
    ring(env.x, env.y, L2);
    for (let b = 1; b <= 4; b++) ring(env.x, env.y, -BASEMENT_H * b);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    floorLines.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x7cc8ea, transparent: true, opacity: 0.22, depthWrite: false })));
    floorLines.visible = false;
    root.add(floorLines);
    siteSet.add(floorLines);
  }

  // ---------- lift cores (traced from the typical floor plan) ----------
  // [x, y] centre in plan metres, [w, d] size; every shaft runs B4 → roof.
  const LIFTS = [
    // Block E: 4 passenger lifts + fire lift
    ...[24.0, 26.4, 28.8, 31.2].map((x) => ({ x, y: 13.75, w: 2.2, d: 2.4, block: 'E' })),
    { x: 40.0, y: 17.0, w: 2.2, d: 2.4, block: 'E', fire: true },
    // Block A
    ...[22.5, 24.9, 31.1, 33.5].map((x) => ({ x, y: 130.25, w: 2.2, d: 2.4, block: 'A' })),
    { x: 40.3, y: 126.9, w: 2.2, d: 2.4, block: 'A', fire: true },
    // Block C / D junction
    ...[65.0, 67.4, 77.2, 79.6].map((y) => ({ x: 38.5, y, w: 2.2, d: 2.2, block: 'C' })),
    { x: 38.5, y: 70.1, w: 2.2, d: 2.2, block: 'C', fire: true },
    { x: 42.6, y: 74.9, w: 2.2, d: 2.2, block: 'C', fire: true },
    // Block D and Block B spine
    ...[49.7, 51.8, 54.0, 56.1].map((y) => ({ x: 46.8, y, w: 2.2, d: 2.0, block: 'D' })),
    ...[88.6, 90.7, 92.8, 95.0].map((y) => ({ x: 46.8, y, w: 2.2, d: 2.0, block: 'B' })),
  ];
  const liftGroup = new THREE.Group();
  const liftCars = [];
  const liftShaftMats = [];
  const liftExtras = []; // cars + machine rooms: shown in the lifts view only
  {
    const bottom = -BASEMENT_H * 4, top = ROOF_Y + 3.6;
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xffb02e, roughness: 0.5, transparent: true, opacity: 0.22, depthWrite: false, emissive: 0x6b3d00, emissiveIntensity: 0.25 });
    const fireMat = new THREE.MeshStandardMaterial({ color: 0xff5a3c, roughness: 0.5, transparent: true, opacity: 0.24, depthWrite: false, emissive: 0x6b1200, emissiveIntensity: 0.3 });
    liftShaftMats.push([shaftMat, 0.22], [fireMat, 0.24]);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xffc86b, transparent: true, opacity: 0.85 });
    const fireEdge = new THREE.LineBasicMaterial({ color: 0xff8a6b, transparent: true, opacity: 0.9 });
    const carMat = new THREE.MeshStandardMaterial({ color: 0xffd36b, roughness: 0.35, metalness: 0.5, emissive: 0x5a3a00, emissiveIntensity: 0.35 });
    const roomMat = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9 });
    const stops = [-BASEMENT_H * 4, -BASEMENT_H * 3, -BASEMENT_H * 2, -BASEMENT_H, 0, L1, ...Array.from({ length: 34 }, (_, i) => floorBase(i + 2))];
    const rnd = mulberry(77);
    for (const l of LIFTS) {
      const x0 = l.x - l.w / 2, x1 = l.x + l.w / 2, y0 = l.y - l.d / 2, y1 = l.y + l.d / 2;
      const shaft = planBox(l.fire ? fireMat : shaftMat, [x0, x1], [y0, y1], bottom, top);
      shaft.renderOrder = 3;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(shaft.geometry), l.fire ? fireEdge : edgeMat);
      e.position.copy(shaft.position);
      liftGroup.add(shaft, e);
      const car = planBox(carMat, [x0 + 0.25, x1 - 0.25], [y0 + 0.25, y1 - 0.25], 0, 2.5);
      const start = stops[Math.floor(rnd() * stops.length)];
      car.position.y = start + 1.25;
      car.userData.floats = true; // hangs on its ropes inside the shaft
      car.userData.belowGround = true; // and serves the basements down to B4
      liftGroup.add(car);
      liftExtras.push(car);
      liftCars.push({ car, y: start, target: start, wait: rnd() * 4, speed: 3 + rnd() * 1.5, stops, rnd });
    }
    // machine rooms on the roof, one per lift bank
    const banks = new Map();
    for (const l of LIFTS) {
      const b = banks.get(l.block + (l.fire ? 'f' : '')) || { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
      b.x0 = Math.min(b.x0, l.x - l.w / 2); b.x1 = Math.max(b.x1, l.x + l.w / 2);
      b.y0 = Math.min(b.y0, l.y - l.d / 2); b.y1 = Math.max(b.y1, l.y + l.d / 2);
      banks.set(l.block + (l.fire ? 'f' : ''), b);
    }
    for (const b of banks.values()) {
      const mr = planBox(roomMat, [b.x0 - 0.3, b.x1 + 0.3], [b.y0 - 0.3, b.y1 + 0.3], top, top + 1.2);
      liftGroup.add(mr);
      liftExtras.push(mr);
    }
    liftGroup.visible = false;
    root.add(liftGroup);
    siteSet.add(liftGroup);
    animated.push((dt) => {
      if (!liftGroup.visible) return;
      for (const c of liftCars) {
        if (c.wait > 0) { c.wait -= dt; continue; }
        if (Math.abs(c.target - c.y) < 0.01) {
          c.target = c.stops[Math.floor(c.rnd() * c.stops.length)];
          c.wait = 1.5 + c.rnd() * 2.5;
          continue;
        }
        const step = Math.sign(c.target - c.y) * Math.min(Math.abs(c.target - c.y), c.speed * dt);
        c.y += step;
        c.car.position.y = c.y + 1.25;
      }
    });
  }

  // structural views: 'none' | 'basement' | 'lifts' | 'unit'
  // The finished building is hidden and only its structure is shown: ghost
  // massing, floor plates, lift cores (and the basements in 'basement').
  let hiddenForStructure = [];
  let structure = 'none';
  function setStructureMode(mode) {
    if (mode === structure) return;
    const hide = mode !== 'none';
    basements.visible = mode === 'basement';
    ghost.visible = hide;
    floorLines.visible = mode === 'lifts' || mode === 'unit';
    liftGroup.visible = mode === 'lifts' || mode === 'unit';
    for (const [m, base] of liftShaftMats) m.opacity = mode === 'unit' ? base * 0.45 : base; // quieter around a home
    for (const o of liftExtras) o.visible = mode === 'lifts';
    if (hide && structure === 'none') {
      hiddenForStructure = root.children.filter((c) => !siteSet.has(c) && c !== basements && c.visible);
      hiddenForStructure.forEach((c) => (c.visible = false));
      footprintSurface.forEach((c) => (c.visible = false));
    } else if (!hide) {
      hiddenForStructure.forEach((c) => (c.visible = true));
      hiddenForStructure = [];
      footprintSurface.forEach((c) => (c.visible = true));
    }
    const seeThrough = mode === 'basement' || mode === 'lifts';
    ground.material.transparent = seeThrough; ground.material.opacity = seeThrough ? 0.28 : 1;
    ground.material.depthWrite = !seeThrough; ground.material.needsUpdate = true;
    structure = mode;
  }
  function setBasementMode(on) { setStructureMode(on ? 'basement' : 'none'); }

  // ---------- real GIFT City surroundings (loaded after the building is up) ----------
  let surroundings = null;
  function attachSurroundings(data) {
    if (surroundings) return surroundings;
    const sur = buildSurroundings(data, { carCount: 140, carRadius: 2200 });
    // data frame is true-north aligned; this model is plan-aligned → rotate by the plot angle
    sur.group.rotation.y = data.siban.angle;
    sur.group.updateMatrixWorld(true);
    root.add(sur.group);
    siteSet.add(sur.group);
    nightMats.push(...sur.nightMats);
    for (const n of sur.nightMats) n.mat.emissiveIntensity = n.day + (n.night - n.day) * nightT;
    animated.push((dt) => sur.update(dt));
    const labels = sur.labels.map((l) => ({ ...l, pos: l.pos.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), data.siban.angle) }));
    surroundings = { ...sur, labels };
    return surroundings;
  }

  let nightT = 0;
  function setNight(t) {
    nightT = t;
    for (const n of nightMats) n.mat.emissiveIntensity = n.day + (n.night - n.day) * t;
  }

  function update(dt) { for (const f of animated) f(dt); }

  return { root, pickables, masses, basements, ground, setNight, update, setBasementMode, setStructureMode, attachSurroundings, LIFTS };
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}