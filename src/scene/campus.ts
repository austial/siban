import * as THREE from 'three';
import {
  BLOCKS, MASSES, SLOTS, SITE, GROUND_H, PODIUM_H, FLOOR_H, ROOF_Y, BASEMENT_H,
  REFUGE_FLOORS, SKIP_FLOOR, EXT_BALCONY_FLOORS, RESIDENTIAL_FLOORS, floorBase,
} from '../data/layout';
import * as T from './textures';

export const CX = SITE.center.x;
export const CZ = SITE.center.y;
export const W = (px, h, py) => new THREE.Vector3(px - CX, h, py - CZ);

const L1 = GROUND_H; // top of ground floor (podium deck level)
const L2 = GROUND_H + PODIUM_H; // first residential floor base
const CROWN = floorBase(34);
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
  const env = { x: [1.3, 52.8], y: [1.8, 142.3] };
  {
    const w = env.x[1] - env.x[0], d = env.y[1] - env.y[0];
    const geo = uvBox(w, GROUND_H, d, 8, GROUND_H, 0, 0);
    const lobbyMat = clubMat;
    const m = new THREE.Mesh(geo, [lobbyMat, retailMat, deckPave, charcoal, retailMat, retailMat]);
    deckPave.map = setRepeat(deckPave.map, w / 6, d / 6);
    m.position.copy(W((env.x[0] + env.x[1]) / 2, GROUND_H / 2, (env.y[0] + env.y[1]) / 2));
    m.userData.kind = 'podium';
    add(m, { pick: true });
    // canopy band over retail
    for (const [x, y] of [[[env.x[0] - 1.2, env.x[0]], env.y], [env.x, [env.y[0] - 1.2, env.y[0]]], [env.x, [env.y[1], env.y[1] + 1.2]]]) {
      add(planBox(charcoal, x, y, GROUND_H - 0.9, GROUND_H - 0.55));
    }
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
  {
    const items = [];
    for (const f of RESIDENTIAL_FLOORS) {
      if (f >= 34) continue;
      const ext = EXT_BALCONY_FLOORS.includes(f);
      for (const [bid, slots] of Object.entries(SLOTS)) {
        const b = BLOCKS[bid];
        for (const s of slots) {
          if (f === 2 && bid === 'C' && ['03', '04', '05', '06'].includes(s.no)) continue;
          const sw = s.b - s.a;
          const bw = Math.min(sw - 1.0, ext ? 6.2 : 3.1);
          if (bw < 1.6) continue;
          const mid = (s.a + s.b) / 2;
          let px, py, nx = 0, ny = 0, along;
          if (b.axis === 'x') {
            px = mid; along = 'x';
            if (s.side === 'N') { py = b.y[0]; ny = -1; } else { py = b.y[1]; ny = 1; }
          } else {
            py = mid; along = 'y';
            if (s.side === 'W') { px = b.x[0]; nx = -1; } else { px = b.x[1]; nx = 1; }
          }
          // skip balconies that would sit inside another mass (block junctions)
          const cx = px + nx * 0.6, cy = py + ny * 0.6;
          if (MASSES.some((ms) => cx > ms.x[0] && cx < ms.x[1] && cy > ms.y[0] && cy < ms.y[1])) continue;
          items.push({ f, px, py, nx, ny, along, bw });
        }
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const slab = new THREE.InstancedMesh(geo, creamMat, items.length);
    const rail = new THREE.InstancedMesh(geo, glass, items.length);
    const plant = new THREE.InstancedMesh(geo, hedgeMat, items.length);
    const o = new THREE.Object3D();
    const D = 1.15;
    items.forEach((it, i) => {
      const y = floorBase(it.f);
      const ox = it.nx * D / 2, oy = it.ny * D / 2;
      const sx = it.along === 'x' ? it.bw : D, sz = it.along === 'x' ? D : it.bw;
      o.position.copy(W(it.px + ox, y + 0.09, it.py + oy)); o.scale.set(sx, 0.18, sz); o.updateMatrix(); slab.setMatrixAt(i, o.matrix);
      o.position.copy(W(it.px + it.nx * (D - 0.03), y + 0.65, it.py + it.ny * (D - 0.03)));
      o.scale.set(it.along === 'x' ? it.bw : 0.04, 0.95, it.along === 'x' ? 0.04 : it.bw); o.updateMatrix(); rail.setMatrixAt(i, o.matrix);
      const pw = it.bw * 0.35;
      o.position.copy(W(it.px + it.nx * (D - 0.3) + (it.along === 'x' ? it.bw * 0.28 : 0), y + 0.45, it.py + it.ny * (D - 0.3) + (it.along === 'y' ? it.bw * 0.28 : 0)));
      o.scale.set(it.along === 'x' ? pw : 0.35, 0.55, it.along === 'x' ? 0.35 : pw); o.updateMatrix(); plant.setMatrixAt(i, o.matrix);
    });
    slab.castShadow = true; slab.receiveShadow = true;
    plant.castShadow = true;
    slab.userData.kind = 'balcony';
    root.add(slab, rail, plant);
    pickables.push(slab);
  }

  // ---------- sky bridges at refuge floors (Skyverse) ----------
  {
    const truss = T.trussTexture();
    const trussMat = new THREE.MeshStandardMaterial({ map: truss, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6 });
    const spans = [{ x: [44.2, 52.5], y: [19.6, 28.5] }, { x: [44.2, 52.5], y: [115.5, 124.3] }];
    for (const f of [...REFUGE_FLOORS, SKIP_FLOOR]) {
      const y0 = floorBase(f);
      for (const s of spans) {
        add(planBox(creamDark, s.x, s.y, y0 - 0.15, y0 + 0.35));
        add(planBox(charcoal, s.x, s.y, y0 + FLOOR_H - 0.3, y0 + FLOOR_H));
        add(planBox(glass, [s.x[0] + 0.1, s.x[1] - 0.1], [s.y[0] + 0.05, s.y[1] - 0.05], y0 + 0.35, y0 + FLOOR_H - 0.3), { cast: false });
        add(planBox(hedgeMat, [s.x[0] + 0.8, s.x[1] - 0.8], [s.y[0] + 1, s.y[0] + 2.2], y0 + 0.35, y0 + 1.1));
        add(planBox(hedgeMat, [s.x[0] + 0.8, s.x[1] - 0.8], [s.y[1] - 2.2, s.y[1] - 1], y0 + 0.35, y0 + 1.1));
        for (const sx of [s.x[0] - 0.05, s.x[1] + 0.05]) {
          const p = new THREE.Mesh(new THREE.PlaneGeometry(s.y[1] - s.y[0], FLOOR_H), trussMat);
          p.rotation.y = Math.PI / 2;
          p.position.copy(W(sx, y0 + FLOOR_H / 2, (s.y[0] + s.y[1]) / 2));
          root.add(p);
        }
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
    sign(27, BLOCKS.A.y[1] + 0.9, 0); // south face of A
    sign(27, BLOCKS.E.y[0] - 0.9, Math.PI); // north face of E
    sign(BLOCKS.D.x[1] + 0.9, 72, Math.PI / 2); // east face of spine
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
  // pickleball (floor 2, between E and spine) & box cricket (between spine and A)
  {
    const pk = new THREE.MeshStandardMaterial({ map: T.courtTexture('pickleball'), roughness: 0.8 });
    root.add(flat(pk, [35.5, 51], [20.4, 27.7], L2 + 0.03));
    const ck = new THREE.MeshStandardMaterial({ map: T.courtTexture('cricket'), roughness: 0.8 });
    root.add(flat(ck, [35.5, 51.5], [116.2, 123.6], L2 + 0.03));
    const net = new THREE.MeshStandardMaterial({ color: 0x2b2f34, transparent: true, opacity: 0.25, roughness: 0.6, side: THREE.DoubleSide });
    for (const s of [{ x: [34.6, 52], y: [19.9, 28.2] }, { x: [34.6, 52], y: [115.8, 124] }]) {
      const h = 5;
      add(planBox(net, s.x, [s.y[0], s.y[0] + 0.05], L2, L2 + h), { cast: false });
      add(planBox(net, s.x, [s.y[1] - 0.05, s.y[1]], L2, L2 + h), { cast: false });
      add(planBox(net, [s.x[0], s.x[0] + 0.05], s.y, L2, L2 + h), { cast: false });
      add(planBox(net, [s.x[1] - 0.05, s.x[1]], s.y, L2, L2 + h), { cast: false });
    }
  }

  // ---------- site & surroundings ----------
  const grass = new THREE.MeshStandardMaterial({ map: setRepeat(T.grassTexture(), 120, 120), roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true;
  ground.userData.kind = 'ground';
  site(ground);

  const sitePave = new THREE.MeshStandardMaterial({ map: setRepeat(T.pavingTexture('#cfc7b8', '#b9b0a0', 256, 4), 18, 40), roughness: 0.95 });
  footprintSurface.push(site(flat(sitePave, [-8, 56], [-6, 150], 0.01)));
  // landscape strips with planters around the plot
  site(flat(greenMat, [-8, -3.5], [-6, 150], 0.03));
  site(flat(greenMat, [-8, 56], [146, 150], 0.03));
  site(flat(greenMat, [-8, 56], [-6, -2.5], 0.03));

  const roads = [];
  const road = (x, y, lanes, along, median = false) => {
    const tex = T.roadTexture(lanes, { median });
    const len = along === 'y' ? y[1] - y[0] : x[1] - x[0];
    const t = tex.clone(); t.needsUpdate = true;
    t.repeat.set(1, len / 12);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 });
    const p = flat(m, x, y, 0.02);
    if (along === 'x') {
      // rotate texture so lanes run along x
      t.rotation = Math.PI / 2; t.center.set(0.5, 0.5); t.repeat.set(1, len / 12);
    }
    site(p); roads.push({ x, y, along, lanes });
    return p;
  };
  // West: 18 m main road
  road([-27, -9], [-400, 520], 4, 'y', true);
  site(flat(pavingMat, [-9, -8], [-400, 520], 0.035));
  // East: internal driveway
  road([56, 66], [-60, 210], 2, 'y');
  // South: service road + 100 m main road
  road([-400, 520], [151, 159], 2, 'x');
  site(flat(greenMat, [-400, 520], [159, 170], 0.03));
  road([-400, 520], [170, 198], 8, 'x', true);
  site(flat(greenMat, [-400, 520], [198, 208], 0.03));
  road([-400, 520], [208, 216], 2, 'x');
  // North: service road + 42 m DP road
  road([-400, 520], [-16, -8], 2, 'x');
  site(flat(greenMat, [-400, 520], [-28, -16], 0.03));
  road([-400, 520], [-58, -28], 6, 'x', true);

  // basement ramps (east side)
  for (const ry of [[44, 52], [112, 120]]) {
    add(planBox(charcoal, [52.8, 56], ry, 0, 1.2));
    add(planBox(creamDark, [52.8, 56], [ry[0] - 0.3, ry[0]], 0, 2.4));
    add(planBox(creamDark, [52.8, 56], [ry[1], ry[1] + 0.3], 0, 2.4));
  }
  // lobby canopies (east entrances A–E)
  for (const ly of [10, 40, 72, 100, 133]) {
    add(planBox(charcoal, [52.8, 56.5], [ly - 4, ly + 4], 4.2, 4.5));
    for (const py of [ly - 3.8, ly + 3.6]) add(planBox(charcoal, [56.2, 56.4], [py, py + 0.2], 0, 4.2));
  }

  // ---------- trees (instanced) ----------
  {
    const trees = [];
    const palms = [];
    const r = mulberry(11);
    for (let y = -40; y < 300; y += 9) { if (y < -8 || y > 150 || (y % 18) === 5) trees.push([-5.5, y]); trees.push([-30 + (r() - 0.5), y + 4]); }
    for (let x = -60; x < 140; x += 10) { trees.push([x, 164 + (r() - 0.5) * 3]); trees.push([x + 5, 203 + (r() - 0.5) * 2]); trees.push([x, -22 + (r() - 0.5) * 3]); }
    for (let y = -4; y < 150; y += 11) trees.push([68.5, y]);
    for (let x = -6; x < 55; x += 8) { trees.push([x, 148]); trees.push([x + 3, -4.2]); }
    // podium deck palms & trees
    for (let y = 24; y < 60; y += 7) palms.push([32.6, y, L1]);
    for (let x = 6; x < 33; x += 6.5) palms.push([x, 99.3, L1]);
    for (let i = 0; i < 9; i++) trees.push([5 + r() * 27, 110 + r() * 12, L1]);
    for (const p of [[3, 64.5], [3, 79.5], [33, 62.3], [33, 81.8], [4, 22.5], [4, 60]]) palms.push([p[0], p[1], L1]);
    // neighbouring land
    for (let i = 0; i < 140; i++) {
      const x = 75 + r() * 300, y = -40 + r() * 190;
      trees.push([x, y]);
    }
    for (let i = 0; i < 160; i++) {
      const x = -320 + r() * 280, y = -120 + r() * 380;
      if (x > -40) continue;
      trees.push([x, y]);
    }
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
    footprintSurface.push(site(...plant(siteRound, [])));
    footprintSurface.push(root.children[root.children.length - 1]);
    root.add(...plant(deckRound, palms));
  }

  // ---------- street lights ----------
  {
    const pts = [];
    for (let y = -100; y < 300; y += 28) pts.push([-8.6, y], [-27.4, y]);
    for (let x = -100; x < 200; x += 28) pts.push([x, 168.6], [x, 199.4], [x, -15.5], [x, -28.5]);
    for (let y = -6; y < 150; y += 20) pts.push([55.6, y]);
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

  // ---------- context: GIFT City skyline ----------
  {
    const ctx = [];
    const r = mulberry(5);
    for (let i = 0; i < 28; i++) {
      const ang = Math.PI * (0.55 + r() * 0.9); // west & south-west
      const dist = 420 + r() * 900;
      ctx.push({ x: Math.cos(ang) * dist, z: Math.sin(ang) * dist * 0.8 + 60, w: 22 + r() * 30, d: 22 + r() * 30, h: 35 + r() * (i < 4 ? 120 : 70) });
    }
    ctx.push({ x: -820, z: -60, w: 40, d: 40, h: 120 }, { x: -760, z: -60, w: 40, d: 40, h: 120 });
    const glassT = T.facadeTextures();
    const m = night(new THREE.MeshStandardMaterial({ color: 0x9fb4c4, roughness: 0.35, metalness: 0.5, emissive: 0xffffff, emissiveMap: glassT.emissiveMap, emissiveIntensity: 0 }), 0.6);
    for (const c of ctx) {
      const geo = uvBox(c.w, c.h, c.d, 12, 12.6, 0, 0);
      const b = new THREE.Mesh(geo, m);
      b.position.set(c.x, c.h / 2, c.z);
      b.castShadow = false; b.receiveShadow = false;
      site(b);
    }
  }

  // ---------- cars ----------
  {
    const lanes = [
      { axis: 'z', x: -24.5, dir: 1 }, { axis: 'z', x: -20.5, dir: 1 }, { axis: 'z', x: -15.5, dir: -1 }, { axis: 'z', x: -11.5, dir: -1 },
      { axis: 'x', z: 173.5, dir: 1 }, { axis: 'x', z: 180, dir: 1 }, { axis: 'x', z: 188, dir: -1 }, { axis: 'x', z: 194.5, dir: -1 },
      { axis: 'x', z: -54, dir: -1 }, { axis: 'x', z: -47, dir: -1 }, { axis: 'x', z: -39, dir: 1 }, { axis: 'x', z: -32, dir: 1 },
    ];
    const r = mulberry(3);
    const cars = [];
    for (const l of lanes) for (let k = 0; k < 5; k++) cars.push({ ...l, t: r() * 900, speed: 9 + r() * 7 });
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 1.4, 4.4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.6 }), cars.length);
    const palette = [0xf5f5f5, 0x1c1f24, 0x8a9199, 0xb23a2e, 0x2f5f9e, 0xd9d4c7, 0x3d4a3c];
    const col = new THREE.Color();
    cars.forEach((c, i) => { col.setHex(palette[Math.floor(r() * palette.length)]); body.setColorAt(i, col); });
    body.castShadow = true;
    site(body);
    const o = new THREE.Object3D();
    animated.push((dt) => {
      cars.forEach((c, i) => {
        c.t = (c.t + c.speed * dt) % 900;
        const s = c.dir > 0 ? -450 + c.t : 450 - c.t;
        if (c.axis === 'z') { o.position.set(c.x - CX, 0.75, s); o.rotation.set(0, 0, 0); }
        else { o.position.set(s, 0.75, c.z - CZ); o.rotation.set(0, Math.PI / 2, 0); }
        o.updateMatrix(); body.setMatrixAt(i, o.matrix);
      });
      body.instanceMatrix.needsUpdate = true;
    });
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

  let hiddenForBasement = [];
  function setBasementMode(on) {
    basements.visible = on;
    ghost.visible = on;
    if (on) {
      hiddenForBasement = root.children.filter((c) => !siteSet.has(c) && c !== basements && c.visible);
      hiddenForBasement.forEach((c) => (c.visible = false));
      footprintSurface.forEach((c) => (c.visible = false));
      ground.material.transparent = true; ground.material.opacity = 0.28; ground.material.depthWrite = false; ground.material.needsUpdate = true;
    } else {
      hiddenForBasement.forEach((c) => (c.visible = true));
      hiddenForBasement = [];
      footprintSurface.forEach((c) => (c.visible = true));
      ground.material.transparent = false; ground.material.opacity = 1; ground.material.depthWrite = true; ground.material.needsUpdate = true;
    }
  }

  function setNight(t) {
    for (const n of nightMats) n.mat.emissiveIntensity = n.day + (n.night - n.day) * t;
  }

  function update(dt) { for (const f of animated) f(dt); }

  return { root, pickables, masses, basements, ground, setNight, update, setBasementMode };
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
