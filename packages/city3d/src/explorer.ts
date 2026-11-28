// @ts-nocheck — internals ported from plain JS and typed loosely; createExplorer's signature and hooks are typed. See README (known debt).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createKeyboardNav } from './keyboardNav';
import { createSurfaceZoom } from './surfaceZoom';
import { planFlight } from './flightPath';
import { buildPlanModel, loadPlan, loadPlanTexture, setPlanBase } from './dollhouse/planModel';
import { assertBuilding, indexBuilding, defaultResolvePick, type Building, type FloorId, type UnitDef, type AmenityDef } from './building';
import { DEV } from './env';
import type {} from './checkTarget';

const OUT = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const CORRIDOR = { N: 's', S: 'n', E: 'w', W: 'e' }; // the corridor side of a home facing N/S/E/W
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export interface ExplorerHooks {
  onUnitSelect?(u: UnitDef, source?: string): void;
  onFloorSelect?(f: FloorId, source?: string): void;
  onVerse?(v: AmenityDef | null): void;
  onHover?(info: { unit?: UnitDef | null; floor?: FloorId } | null): void;
  onTourStep?(i: number, n: number, id: string): void;
  onTourEnd?(): void;
  onFrame?(azimuth: number): void;
  onEmptyClick?(): void;
  onTimeOfDay?(m: 'day' | 'dusk'): void;
  onBasements?(on: boolean): void;
  onLifts?(on: boolean): void;
  onHotspots?(on: boolean): void;
  onContextLabels?(on: boolean): void;
  onPanelClose?(): void;
  onHelp?(): void;
  onFocusChange?(focused: boolean): void;
  onSpace?(held: boolean): void;
  onEnterUnit?(u: UnitDef): void;
  onSurroundings?(): void;
}

/**
 * The building explorer: a building's detailed model in its real surroundings, with floor and
 * home picking, structure views (basements, lifts, a home in place), amenity hotspots and the tour.
 */
export function createExplorer(container: HTMLElement, building: Building, hooks: ExplorerHooks = {}) {
  assertBuilding(building);
  const B = building;
  const ix = indexBuilding(B);
  const CX = B.site.center.x, CZ = B.site.center.y;
  const W = (px, h, py) => new THREE.Vector3(px - CX, h, py - CZ);
  const PRESETS = B.views;
  const VERSES = B.amenities ?? [];
  const TOUR = B.tour ?? [];
  const ROOF_Y = B.roofY;
  const FLOOR_H = B.floorHeight;
  const MASSES = B.masses;
  const PODIUM_RECT = B.podium?.rect ?? B.site.envelope;
  const floorBase = ix.floorBase, floorHeight = ix.floorHeight;
  const kindOf = (f) => ix.floor(f)?.kind;
  // floor order used by PageUp / PageDown
  const FLOOR_ORDER = ix.floorsUp.map((f) => f.id);
  if (B.planBase) setPlanBase(B.planBase);
  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'xp-canvas';
  container.appendChild(canvasWrap);
  const labelLayer = document.createElement('div');
  labelLayer.className = 'xp-labels';
  container.appendChild(labelLayer);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasWrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.25, 9000);
  camera.position.set(...PRESETS.home.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...PRESETS.home.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 1.2; // from the surface under the cursor: read a shop sign, look into a home
  controls.maxDistance = 2400;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.zoomToCursor = true;
  controls.screenSpacePanning = true;
  controls.autoRotateSpeed = 0.35;
  controls.update();

  // environment & sky
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sky = new Sky();
  sky.scale.setScalar(8000);
  scene.add(sky);
  const sun = new THREE.Vector3();
  const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x6b5a45, 0.8);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 2.5);
  dir.castShadow = true;
  dir.shadow.mapSize.set(4096, 4096);
  const sc = dir.shadow.camera;
  sc.left = -190; sc.right = 190; sc.top = 190; sc.bottom = -190; sc.near = 50; sc.far = 1200;
  dir.shadow.bias = -0.0003;
  dir.shadow.normalBias = 0.5;
  scene.add(dir, dir.target);
  scene.fog = new THREE.Fog(0xcfd8de, 1400, 7000);

  const campus = B.createModel(renderer);
  scene.add(campus.root);

  // ---------- highlights ----------
  const selMat = new THREE.MeshBasicMaterial({ color: 0x00d0ff, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false });
  const selEdge = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });
  const hovMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false });
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x19c3f0, transparent: true, opacity: 0.13, depthWrite: false });
  const unitBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), selMat);
  const unitEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), selEdge);
  const hoverBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), hovMat);
  unitBox.renderOrder = hoverBox.renderOrder = 10; unitEdges.renderOrder = 11;
  unitBox.visible = unitEdges.visible = hoverBox.visible = false;
  scene.add(unitBox, unitEdges, hoverBox);
  const floorGroup = new THREE.Group();
  scene.add(floorGroup);

  function placeUnitBox(mesh, u, inflate = 0.35) {
    const y0 = floorBase(u.levels[0]) + 0.05;
    const y1 = floorBase(u.levels[u.levels.length - 1]) + FLOOR_H - 0.05;
    const x0 = u.rect.x[0] - inflate, x1 = u.rect.x[1] + inflate, z0 = u.rect.y[0] - inflate, z1 = u.rect.y[1] + inflate;
    mesh.position.set((x0 + x1) / 2 - CX, (y0 + y1) / 2, (z0 + z1) / 2 - CZ);
    mesh.scale.set(x1 - x0 + (OUT[u.side][0] ? 1.4 : 0), y1 - y0, z1 - z0 + (OUT[u.side][1] ? 1.4 : 0));
    // push the box out over the balcony
    mesh.position.x += OUT[u.side][0] * 0.7;
    mesh.position.z += OUT[u.side][1] * 0.7;
  }

  function showFloor(f, linesOnly = false) {
    floorGroup.clear();
    if (f == null) return;
    const mk = (x, y, h0, h1) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x[1] - x[0], h1 - h0, y[1] - y[0]), floorMat);
      m.position.set((x[0] + x[1]) / 2 - CX, (h0 + h1) / 2, (y[0] + y[1]) / 2 - CZ);
      m.renderOrder = 9;
      m.visible = !linesOnly;
      floorGroup.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.9 }));
      e.position.copy(m.position);
      floorGroup.add(e);
    };
    const p = 0.6;
    const R = PODIUM_RECT;
    if (kindOf(f) === 'podium') {
      mk([R.x[0] - p, R.x[1] + p], [R.y[0] - p, R.y[1] + p], floorBase(f), floorBase(f) + floorHeight(f));
    } else if (kindOf(f) === 'roof') {
      for (const ms of MASSES) mk([ms.x[0] - p, ms.x[1] + p], [ms.y[0] - p, ms.y[1] + p], ROOF_Y, ROOF_Y + 2.8);
    } else if (kindOf(f) === 'basement') {
      const y = floorBase(f);
      mk(R.x, R.y, y, y + floorHeight(f));
    } else {
      const y0 = floorBase(f);
      for (const ms of MASSES) mk([ms.x[0] - p, ms.x[1] + p], [ms.y[0] - p, ms.y[1] + p], y0, y0 + FLOOR_H);
    }
  }

  // ---------- labels (verse hotspots + block letters) ----------
  const labels = [];
  function addLabel(el, pos) { labelLayer.appendChild(el); labels.push({ el, pos }); return el; }
  for (const v of VERSES) {
    const el = document.createElement('button');
    el.className = 'xp-hotspot';
    el.style.setProperty('--c', v.color);
    el.innerHTML = `<span class="dot"></span><span class="txt">${v.name}</span>`;
    el.title = `${v.name} — ${v.tagline}`;
    el.addEventListener('click', (e) => { e.stopPropagation(); flyToVerse(v.id); });
    addLabel(el, W(v.hotspot.x, v.hotspot.h, v.hotspot.y));
  }
  for (const { id, x, y } of B.blockLabels ?? []) {
    const el = document.createElement('div');
    el.className = 'xp-block';
    el.textContent = id;
    el.title = `Block ${id}`;
    addLabel(el, W(x, ROOF_Y + 6, y));
  }
  const tmp = new THREE.Vector3();
  const occRay = new THREE.Raycaster();
  const occTargets = () => campus.pickables.filter((o) => o.userData.kind === 'tower' || o.userData.kind === 'podium');
  let occFrame = 0;
  function updateOcclusion() {
    const targets = occTargets();
    for (const l of labels) {
      const d = camera.position.distanceTo(l.pos);
      occRay.set(camera.position, tmp.copy(l.pos).sub(camera.position).normalize());
      occRay.far = Math.max(0, d - 8);
      const hit = occRay.intersectObjects(targets, false)[0];
      l.el.classList.toggle('occluded', !!hit);
    }
  }
  function updateLabels() {
    if (occFrame++ % 6 === 0) updateOcclusion();
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    for (const l of labels) {
      tmp.copy(l.pos).project(camera);
      if (tmp.z > 1 || tmp.x < -1.1 || tmp.x > 1.1 || tmp.y < -1.1 || tmp.y > 1.1) { l.el.style.display = 'none'; continue; }
      if (l.ctx) {
        const d = camera.position.distanceTo(l.pos);
        if (d > l.range || structure !== 'none' || !ctxOn) { l.el.style.display = 'none'; continue; }
        l.el.style.opacity = String(Math.max(0.45, Math.min(1, 1.5 - d / l.range)));
      }
      const sy = ((1 - tmp.y) / 2) * h;
      if (sy < 72) { l.el.style.display = 'none'; continue; } // keep clear of the site header
      l.el.style.display = '';
      if (l.el.classList.contains('xp-hotspot')) l.el.classList.toggle('far', camera.position.distanceTo(l.pos) > 300);
      l.el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)`;
    }
  }

  // ---------- time of day ----------
  let mode = 'day';
  function setTimeOfDay(m) {
    mode = m;
    const dusk = m === 'dusk';
    const elevation = dusk ? 7 : 52;
    const azimuth = dusk ? 255 : 215;
    sun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));
    const u = sky.material.uniforms;
    u.turbidity.value = dusk ? 8 : 4;
    u.rayleigh.value = dusk ? 3 : 1.2;
    u.mieCoefficient.value = dusk ? 0.012 : 0.004;
    u.mieDirectionalG.value = dusk ? 0.92 : 0.8;
    u.sunPosition.value.copy(sun);
    dir.position.copy(sun).multiplyScalar(500);
    dir.color.set(dusk ? 0xffb27a : 0xfff4e6);
    dir.intensity = dusk ? 1.4 : 3.2;
    hemi.intensity = dusk ? 0.7 : 1.0;
    hemi.color.set(dusk ? 0x8fa3c9 : 0xdfeaf5);
    scene.environmentIntensity = dusk ? 0.25 : 0.55;
    renderer.toneMappingExposure = dusk ? 0.95 : 0.62;
    scene.fog.color.set(dusk ? 0x5c6a86 : 0xcfdbe4);
    campus.setNight(dusk ? 1 : 0);
    hooks.onTimeOfDay?.(m);
  }
  setTimeOfDay('day');

  // ---------- picking ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hoverInfo = null;
  let selected = null;
  let selectedFloor = null;

  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(campus.pickables, false);
    const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    const hit = hits.find((h) => shown(h.object));
    if (!hit) return null;
    const p = hit.point;
    const kind = hit.object.userData.kind;
    const h = {
      kind, userData: hit.object.userData, px: p.x + CX, py: p.z + CZ, y: p.y,
      upFacing: !!hit.face && Math.abs(hit.face.normal.y) > 0.9 && kind !== 'balcony',
    };
    // named glTF nodes (unit:<id>, floor:<id>) and data pick volumes say what they are
    if (kind === 'unit' && ix.unit(h.userData.unitId)) { const u = ix.unit(h.userData.unitId); return { floor: u.floor, unit: u }; }
    if (kind === 'floor' && h.userData.floor != null) return { floor: h.userData.floor };
    return (B.resolvePick ?? defaultResolvePick)(h, ix);
  }

  function setHover(info) {
    hoverInfo = info;
    if (info?.unit && info.unit !== selected) {
      placeUnitBox(hoverBox, info.unit, 0.2);
      hoverBox.visible = true;
    } else hoverBox.visible = false;
    hooks.onHover?.(info);
  }

  let down = null;
  let pendingMove = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; interact(); });
  renderer.domElement.addEventListener('pointermove', (e) => { pendingMove = e; });
  renderer.domElement.addEventListener('pointerleave', () => { pendingMove = null; setHover(null); });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6 || nav?.spaceHeld) return;
    const info = pick(e.clientX, e.clientY);
    if (!info) { hooks.onEmptyClick?.(); return; }
    if (info.unit) selectUnit(info.unit.id, { fly: false, source: '3d' });
    else selectFloor(info.floor, { source: '3d' });
  });

  function selectUnit(id, { fly = true, source } = {}) {
    const u = ix.unit(id);
    if (!u) return;
    const same = selected === u && homeShown;
    selected = u;
    hoverBox.visible = false;
    selectedFloor = u.floor;
    stopTour();
    if (!same) {
      // the building goes structural and the home's dollhouse appears in its place
      setStructure('unit');
      showFloor(u.floor, true);
      showHome(u);
      if (fly || source === '3d') flyToHome(u);
    }
    hooks.onUnitSelect?.(u, source);
  }

  function selectFloor(f, { source, fly = false } = {}) {
    selectedFloor = f;
    selected = null;
    unitBox.visible = unitEdges.visible = false;
    hideHome();
    if (structure === 'unit') setStructure('none');
    showFloor(f);
    if (fly) flyToFloor(f);
    hooks.onFloorSelect?.(f, source);
  }

  function clearSelection() {
    selected = null; selectedFloor = null;
    unitBox.visible = unitEdges.visible = false;
    hideHome();
    if (structure === 'unit') setStructure('none');
    showFloor(null);
  }

  // ---------- the selected home, in place ----------
  let home = null; // { group, dispose }
  let homeShown = false;
  let homeToken = 0;
  const planTex = new Map();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe4e9ed, roughness: 0.9, transparent: true, opacity: 0.6 });
  const outlineMat = new THREE.LineBasicMaterial({ color: 0x5f7a8f, transparent: true, opacity: 0.7 });
  let plates = [];
  function showHome(u) {
    hideHome();
    homeShown = true;
    const token = ++homeToken;
    // a faint, clickable floor plate: pick another home on this floor
    const y = floorBase(u.floor);
    for (const ms of MASSES) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(ms.x[1] - ms.x[0], 0.12, ms.y[1] - ms.y[0]), plateMat);
      m.position.copy(W((ms.x[0] + ms.x[1]) / 2, y - 0.08, (ms.y[0] + ms.y[1]) / 2));
      m.userData = { kind: 'floorplate', floor: u.floor };
      scene.add(m);
      m.receiveShadow = true;
      campus.pickables.push(m);
      plates.push(m);
    }
    // every home on this floor, outlined on the plate
    const pts = [];
    for (const o of ix.unitsOnFloor(u.floor)) {
      const [x0, x1] = o.rect.x, [z0, z1] = o.rect.y, yy = y + 0.01;
      const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      for (let i = 0; i < 4; i++) pts.push(c[i][0] - CX, yy, c[i][1] - CZ, c[(i + 1) % 4][0] - CX, yy, c[(i + 1) % 4][1] - CZ);
    }
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const outline = new THREE.LineSegments(og, outlineMat);
    scene.add(outline);
    plates.push(outline);
    const type = B.unitTypes[u.typeId];
    if (!planTex.has(type.plan)) planTex.set(type.plan, loadPlanTexture(type.plan, renderer));
    loadPlan(u.typeId).then((data) => {
      if (token !== homeToken || disposed) return;
      const built = buildPlanModel(data, planTex.get(type.plan));
      const g = new THREE.Group();
      // a mirrored home is the drawing flipped left-right before it is turned to face the corridor
      const body = new THREE.Group();
      if (u.mirror) body.scale.x = -1;
      g.add(body);
      built.levels.forEach((lv, i) => { lv.position.y = i * FLOOR_H; body.add(lv); });
      placeHome(g, data.levels[0], u);
      scene.add(g);
      home = { group: g, dispose: built.dispose };
    }).catch(() => {
      // no traced plan: fall back to the highlight box
      if (token !== homeToken) return;
      placeUnitBox(unitBox, u, 0.3);
      unitEdges.position.copy(unitBox.position); unitEdges.scale.copy(unitBox.scale);
      unitBox.visible = unitEdges.visible = true;
    });
  }
  function hideHome() {
    homeToken++;
    homeShown = false;
    if (home) { scene.remove(home.group); home.dispose(); home = null; }
    for (const m of plates) {
      scene.remove(m); m.geometry.dispose();
      if (m.isLineSegments) continue;
      const i = campus.pickables.indexOf(m); if (i >= 0) campus.pickables.splice(i, 1);
    }
    plates = [];
  }
  /** Turn the drawing so its entrance faces the corridor, then sit it on the home's footprint. */
  function placeHome(g, L, u) {
    // flipping the drawing left-right also swaps an east/west entrance
    const es0 = L.entrySide || 's';
    const es = u.mirror && (es0 === 'e' || es0 === 'w') ? (es0 === 'e' ? 'w' : 'e') : es0;
    const want = u.entry ?? CORRIDOR[u.side]; // corner homes open off the corridor's end
    const [ex, ez] = DIR[es], [wx, wz] = DIR[want];
    let th = 0;
    for (let k = 0; k < 4; k++) {
      const t = (k * Math.PI) / 2, c = Math.round(Math.cos(t)), sn = Math.round(Math.sin(t));
      if (ex * c + ez * sn === wx && -ex * sn + ez * c === wz) { th = t; break; }
    }
    g.rotation.y = th;
    const c = Math.cos(th), sn = Math.sin(th);
    // the home's footprint is its outer walls: the traced bbox also spans the service shaft the
    // tracer leaves out, which pushed every home up to ~1 m off its slot
    const W0 = L.walls?.length ? L.walls : null;
    const [b0, b1, b2, b3] = W0
      ? [Math.min(...W0.map((w) => w[0])), Math.min(...W0.map((w) => w[1])), Math.max(...W0.map((w) => w[2])), Math.max(...W0.map((w) => w[3]))]
      : L.bbox;
    const [f0, f2] = u.mirror ? [-b2, -b0] : [b0, b2];
    const xs = [], zs = [];
    for (const [x, z] of [[f0, b1], [f2, b1], [f0, b3], [f2, b3]]) { xs.push(x * c + z * sn); zs.push(-x * sn + z * c); }
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const r = u.rect;
    let tx, tz;
    if (want === 'n' || want === 's') {
      tx = (r.x[0] + r.x[1]) / 2 - (minX + maxX) / 2;
      tz = want === 's' ? r.y[1] - maxZ : r.y[0] - minZ;
    } else {
      tz = (r.y[0] + r.y[1]) / 2 - (minZ + maxZ) / 2;
      tx = want === 'e' ? r.x[1] - maxX : r.x[0] - minX;
    }
    g.position.set(tx - CX, floorBase(u.floor) + 0.03, tz - CZ);
  }
  function flyToHome(u) {
    const cx = (u.rect.x[0] + u.rect.x[1]) / 2, cy = (u.rect.y[0] + u.rect.y[1]) / 2;
    const t = W(cx, floorBase(u.floor) + 1.2, cy);
    const [ox, oz] = OUT[u.side];
    const pos = t.clone().add(new THREE.Vector3(ox * 17 - oz * 7, 24, oz * 17 + ox * 7));
    flyTo(pos, t, 1.4);
  }

  // ---------- camera animation ----------
  // Flights route round (or over) the towers instead of cutting through them (flightPath.ts);
  // longer flights take longer. flyTo returns the flight time in seconds.
  const OBSTACLES = [
    ...MASSES.map((m) => new THREE.Box3(new THREE.Vector3(m.x[0] - CX, 0, m.y[0] - CZ), new THREE.Vector3(m.x[1] - CX, ROOF_Y + 6, m.y[1] - CZ))),
    ...(B.podium ? [new THREE.Box3(new THREE.Vector3(B.site.envelope.x[0] - CX, 0, B.site.envelope.y[0] - CZ), new THREE.Vector3(B.site.envelope.x[1] - CX, B.podium.top, B.site.envelope.y[1] - CZ))] : []), // podium
  ];
  const KEEP_OUT = OBSTACLES.map((b) => b.clone().expandByScalar(2.5));
  let anim = null;
  function flyTo(pos, target, dur = 1.6) {
    const p0 = camera.position.clone(), p1 = pos.clone();
    const path = planFlight(p0, p1, { boxes: OBSTACLES, hard: 2.5, soft: 8, floorY: 3 });
    const d = Math.max(dur, Math.min(4.2, path.getLength() / 110));
    anim = { t: 0, dur: d, path, p1, t0: controls.target.clone(), t1: target.clone() };
    return d;
  }
  function flyToUnit(u) {
    const cx = (u.rect.x[0] + u.rect.x[1]) / 2, cy = (u.rect.y[0] + u.rect.y[1]) / 2;
    const y = floorBase(u.floor) + 1.5;
    const t = W(cx, y, cy);
    const [ox, oz] = OUT[u.side];
    const dist = 85;
    const side = u.corner ? OUT[u.corner] : [0, 0];
    const pos = t.clone().add(new THREE.Vector3((ox + side[0] * 0.5) * dist, 22, (oz + side[1] * 0.5) * dist));
    flyTo(pos, t);
  }
  function flyToFloor(f) {
    const def = ix.floor(f);
    const y = def?.focusY ?? (def?.kind === 'roof' ? ROOF_Y : floorBase(f));
    const dirV = camera.position.clone().sub(controls.target).setY(0).normalize();
    const t = new THREE.Vector3(0, y, 0);
    const pos = t.clone().add(dirV.multiplyScalar(240)).add(new THREE.Vector3(0, 70, 0));
    flyTo(pos, t);
  }
  function flyToVerse(id) {
    const v = VERSES.find((x) => x.id === id);
    if (!v) return;
    const at = v.view.at || v.hotspot;
    const t = W(at.x, at.h, at.y);
    const d = flyTo(t.clone().add(new THREE.Vector3(v.view.dx, v.view.dy, v.view.dz)), t, 1.8);
    hooks.onVerse?.(v);
    return d;
  }
  function setView(name) {
    const p = PRESETS[name];
    if (!p) return;
    stopTour();
    flyTo(new THREE.Vector3(...p.pos), new THREE.Vector3(...p.target), 1.4);
  }

  // ---------- tour ----------
  let tour = null;
  const _drift = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function startTour(seq = TOUR) {
    stopTour();
    tour = { seq, i: 0, timer: null, drift: 0 };
    const DWELL = 4.6; // seconds held on each amenity after the camera arrives
    const step = () => {
      if (!tour) return;
      const id = tour.seq[tour.i];
      let fly;
      if (id === 'overview') { fly = flyTo(new THREE.Vector3(...PRESETS.home.pos), new THREE.Vector3(...PRESETS.home.target), 2.4); hooks.onVerse?.(null); }
      else fly = flyToVerse(id) ?? 1.8;
      // a slow orbit while the caption is read: alternate direction, about 1.3°/s
      tour.drift = (tour.i % 2 ? -1 : 1) * 0.022;
      hooks.onTourStep?.(tour.i, tour.seq.length, id);
      tour.i++;
      if (tour.i >= tour.seq.length) { tour.timer = setTimeout(() => { stopTour(); }, fly * 1000 + 1200); return; }
      tour.timer = setTimeout(step, (fly + DWELL) * 1000);
    };
    step();
  }
  function stopTour() {
    if (!tour) return;
    clearTimeout(tour.timer);
    tour = null;
    hooks.onTourEnd?.();
  }

  // ---------- idle auto-rotate ----------
  let lastInteract = performance.now();
  function interact() { lastInteract = performance.now(); controls.autoRotate = false; if (anim) anim = null; if (tour) stopTour(); }
  // scroll / pinch / Z-X zoom toward the surface under the pointer (see surfaceZoom.ts)
  let surroundMeshes = [];
  const zoom = createSurfaceZoom({
    camera, controls, dom: renderer.domElement, scene,
    surfaces: () => [...campus.pickables, ...(campus.ground ? [campus.ground] : []), ...surroundMeshes],
    groundY: 0,
    bounds: { minX: -3000, maxX: 3000, minZ: -3000, maxZ: 3000 },
    onInteract: interact,
  });
  let autoRotateEnabled = true;

  // ---------- structural views: basements, lifts, a selected home ----------
  let structure = 'none';
  let basementsOn = false;
  let liftsOn = false;
  function setStructure(mode) {
    if (mode !== 'unit' && structure === 'unit') { hideHome(); unitBox.visible = unitEdges.visible = false; }
    if (mode !== 'basement' && basementsOn) { basementsOn = false; hooks.onBasements?.(false); }
    if (mode !== 'lifts' && liftsOn) { liftsOn = false; hooks.onLifts?.(false); }
    structure = mode;
    campus.setStructureMode(mode);
    labelLayer.classList.toggle('hide-hotspots', mode !== 'none' || !hotspotsOn);
    controls.maxPolarAngle = mode === 'basement' || mode === 'lifts' ? Math.PI * 0.62 : Math.PI * 0.495;
    // the ground turns see-through in these views so you can look up at the basements
    scene.userData.allowCameraBelow = mode === 'basement' || mode === 'lifts';
  }
  function setBasements(on) {
    if (on) { selected = null; setStructure('basement'); basementsOn = true; }
    else if (basementsOn) setStructure('none');
    hooks.onBasements?.(on);
    const sv = B.structureViews?.basements;
    if (on && sv) flyTo(new THREE.Vector3(...sv.pos), new THREE.Vector3(...sv.target));
    else flyTo(new THREE.Vector3(...PRESETS.home.pos), new THREE.Vector3(...PRESETS.home.target));
  }
  function setLifts(on) {
    if (on) {
      selected = null; selectedFloor = null; showFloor(null);
      setStructure('lifts'); liftsOn = true;
      const sv = B.structureViews?.lifts ?? PRESETS.home;
      flyTo(new THREE.Vector3(...sv.pos), new THREE.Vector3(...sv.target));
    } else if (liftsOn) {
      setStructure('none');
      flyTo(new THREE.Vector3(...PRESETS.home.pos), new THREE.Vector3(...PRESETS.home.target));
    }
    hooks.onLifts?.(on);
  }

  let hotspotsOn = true;
  let ctxOn = true;
  function setHotspotsVisible(v) {
    hotspotsOn = v;
    labelLayer.classList.toggle('hide-hotspots', !v || structure !== 'none');
    hooks.onHotspots?.(v);
  }

  // ---------- keyboard navigation (shared with the GIFT City map) ----------
  let lastView = 'home';
  function setView2(name) { lastView = name; setView(name); }
  function stepFloor(dir) {
    const start = B.defaultFloor ?? ix.floorsUp.find((f) => f.kind === 'residential')?.id ?? FLOOR_ORDER[0];
    let i = FLOOR_ORDER.indexOf(selectedFloor ?? start);
    if (i < 0) i = FLOOR_ORDER.indexOf(start);
    i = Math.max(0, Math.min(FLOOR_ORDER.length - 1, i + dir));
    const f = FLOOR_ORDER[i];
    const isB = kindOf(f) === 'basement';
    if (isB !== basementsOn) setBasements(isB);
    selectFloor(f, { fly: true, source: 'key' });
  }
  // digit keys: 1–9 walk viewKeys, 0 is 'context' (the surroundings) when the building has one
  const VIEW_KEYS = {};
  (B.viewKeys ?? Object.keys(PRESETS)).filter((k) => k !== 'context').slice(0, 9).forEach((k, i) => { VIEW_KEYS[`Digit${i + 1}`] = k; });
  if (PRESETS.context) VIEW_KEYS.Digit0 = 'context';
  const nav = createKeyboardNav({
    container,
    dom: renderer.domElement,
    camera,
    controls,
    bounds: { minX: -3000, maxX: 3000, minZ: -3000, maxZ: 3000 },
    // tap Space: the building ↔ its real surroundings
    onSpaceTap: () => { if (PRESETS.context) setView2(lastView === 'context' ? 'home' : 'context'); },
    onSpaceHold: (held) => hooks.onSpace?.(held),
    onFocusChange: (f) => hooks.onFocusChange?.(f),
    onInteract: interact,
    zoom: (a) => zoom.zoomBy(a),
    onKey: (code) => {
      if (VIEW_KEYS[code]) { if (basementsOn) setBasements(false); if (liftsOn) setLifts(false); setView2(VIEW_KEYS[code]); return true; }
      if (code === 'PageUp' || code === 'BracketRight') { stepFloor(1); return true; }
      if (code === 'PageDown' || code === 'BracketLeft') { stepFloor(-1); return true; }
      if (code === 'KeyN') { setTimeOfDay(mode === 'day' ? 'dusk' : 'day'); return true; }
      if (code === 'KeyB' && B.features?.basements !== false && FLOOR_ORDER.some((f) => kindOf(f) === 'basement')) {
        const on = !basementsOn; setBasements(on);
        const top = [...ix.floorsUp].reverse().find((f) => f.kind === 'basement');
        if (on) selectFloor(top.id, { source: 'key' }); else { clearSelection(); hooks.onPanelClose?.(); }
        return true;
      }
      if (code === 'KeyK' && B.features?.lifts !== false) {
        const on = !liftsOn; if (on) { hooks.onPanelClose?.(); } setLifts(on);
        return true;
      }
      if (code === 'KeyL') { setHotspotsVisible(!hotspotsOn); return true; }
      if (code === 'KeyC') { ctxOn = !ctxOn; hooks.onContextLabels?.(ctxOn); return true; }
      if (code === 'KeyT' && TOUR.length) { if (tour) stopTour(); else { clearSelection(); hooks.onPanelClose?.(); if (basementsOn) setBasements(false); startTour(TOUR); } return true; }
      if (code === 'KeyH' || code === 'Slash') { hooks.onHelp?.(); return true; }
      if (code === 'Enter' && selected) { hooks.onEnterUnit?.(selected); return true; }
      if (code === 'Backspace' || code === 'Delete') { clearSelection(); hooks.onPanelClose?.(); return true; }
      return false;
    },
  });

  // ---------- real surroundings (OpenStreetMap + brochure landmarks) ----------
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  if (B.cityDataUrl && campus.attachSurroundings) fetch(B.cityDataUrl)
    .then((r) => r.json())
    .then((data) => {
      if (disposed) return;
      const sur = campus.attachSurroundings(data);
      surroundMeshes = [sur.sideMesh, sur.capMesh];
      for (const l of sur.labels) {
        const el = document.createElement('div');
        el.className = `xp-ctx k-${l.kind}${l.approx ? ' is-approx' : ''}${l.kind === 'area' ? ` a-${l.sub}` : ''}`;
        el.innerHTML = l.kind === 'bldg' ? `${esc(l.name)}${l.approx ? '<i>≈</i>' : ''}` : esc(l.name);
        labelLayer.appendChild(el);
        // nearby context only; the GIFT City map section covers the wider city
        labels.push({ el, pos: l.pos, ctx: true, range: l.kind === 'gate' ? Infinity : l.kind === 'area' ? 2600 : Math.min(l.range, 1500) });
      }
      hooks.onSurroundings?.();
    })
    .catch(() => { /* surroundings are optional */ });

  // ---------- resize / loop ----------
  let panelOffset = 0;
  let curOffset = 0;
  function applyOffset() {
    const w = container.clientWidth, h = container.clientHeight;
    if (Math.abs(curOffset) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(w, h, curOffset, 0, w, h);
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? Math.min(68, 30 / camera.aspect) : 38;
    applyOffset();
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 }).observe(container);

  const clock = new THREE.Clock();
  let pulse = 0;
  let disposed = false;
  let rafId = 0;
  function loop() {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible) return;
    if (Math.abs(curOffset - panelOffset) > 0.5) {
      curOffset += (panelOffset - curOffset) * Math.min(1, dt * 6);
      applyOffset();
    }
    if (anim) {
      anim.t += dt / anim.dur;
      const k = ease(Math.min(anim.t, 1));
      anim.path.getPointAt(k, camera.position);
      controls.target.lerpVectors(anim.t0, anim.t1, k);
      if (anim.t >= 1) anim = null;
    }
    if (tour && !anim && tour.drift) {
      // orbit the amenity gently; turn back rather than drift into a tower
      _drift.copy(camera.position).sub(controls.target).applyAxisAngle(_up, tour.drift * dt).add(controls.target);
      if (KEEP_OUT.some((b) => b.containsPoint(_drift) && !b.containsPoint(camera.position)) || _drift.y < 2.5) tour.drift = -tour.drift;
      else camera.position.copy(_drift);
    }
    if (autoRotateEnabled && !anim && !tour && !selected && performance.now() - lastInteract > 14000) controls.autoRotate = true;
    nav.update(dt);
    zoom.update(dt);
    controls.update();
    // near plane follows the zoom: close-ups stay sharp, distant views keep depth precision
    const nearWanted = Math.max(0.2, Math.min(2, controls.getDistance() * 0.01));
    if (Math.abs(camera.near - nearWanted) / camera.near > 0.15) { camera.near = nearWanted; camera.updateProjectionMatrix(); }
    hooks.onFrame?.(controls.getAzimuthalAngle());
    if (pendingMove) {
      const e = pendingMove; pendingMove = null;
      if (!down) {
        const info = pick(e.clientX, e.clientY);
        setHover(info);
        renderer.domElement.style.cursor = info ? 'pointer' : 'grab';
      }
    }
    pulse += dt;
    selMat.opacity = 0.5 + Math.sin(pulse * 3.2) * 0.15;
    campus.update(dt);
    updateLabels();
    renderer.render(scene, camera);
  }
  loop();
  // DEV: target for the verify-3d checker (@austial/city3d/dev)
  if (DEV) (window.__check3dTargets ??= new Map()).set('explorer', () => ({
    scene, camera, renderer, controls, labels: labelLayer, groundY: 0,
    render: () => { controls.update(); updateLabels(); renderer.render(scene, camera); },
  }));

  return {
    selectUnit, selectFloor, clearSelection, flyToVerse, setView: setView2, startTour, stopTour, setTimeOfDay, setBasements, setLifts,
    get mode() { return mode; },
    get basements() { return basementsOn; },
    get lifts() { return liftsOn; },
    get touring() { return !!tour; },
    setAutoRotate(v) { autoRotateEnabled = v; if (!v) controls.autoRotate = false; },
    setPanelOffset(px) { panelOffset = window.innerWidth > 900 ? px : 0; },
    setHotspotsVisible,
    focus() { nav.focus(); },
    get floor() { return selectedFloor; },
    /** the building being explored, and its derived lookups */
    building: B,
    index: ix,
    resize,
    dispose() {
      disposed = true;
      if (DEV) window.__check3dTargets?.delete('explorer');
      zoom.dispose();
      cancelAnimationFrame(rafId);
      hideHome();
      planTex.forEach((t) => t.dispose());
      nav.dispose();
      try { renderer.dispose(); } catch { /* noop */ }
      try { renderer.forceContextLoss?.(); } catch { /* noop */ }
      canvasWrap.remove();
      labelLayer.remove();
    },
    _debug: {
      camera, controls, renderer, scene, get anim() { return anim; }, OBSTACLES, planFlight,
      /** what a click at a screen point would select */
      pickAt: (x, y) => { const r = pick(x, y); return r ? { floor: r.floor, unit: r.unit?.id ?? null } : null; },
      model: campus,
      finish() {
        if (anim) { camera.position.copy(anim.p1); controls.target.copy(anim.t1); anim = null; }
        controls.update(); updateLabels(); renderer.render(scene, camera);
      },
    },
  };
}

export type Explorer = ReturnType<typeof createExplorer>;