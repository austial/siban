import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildSurroundings, type CityData } from '../scene/surroundings';
import { createKeyboardNav } from '../scene/keyboardNav';
import { createSurfaceZoom } from '../scene/surfaceZoom';
import * as T from '../scene/textures';
import { MASSES, GROUND_H, PODIUM_H, ROOF_Y, REFUGE_FLOORS, floorBase } from '../data/layout';

// ---------------------------------------------------------------------------
// GIFT City 3D map. Real footprints / roads / river / metro from OpenStreetMap
// (see scripts/build_giftcity.py), plus named "dummy" landmark buildings from the
// Siban brochure map. Siban is modelled in detail on its actual plot.
// Coordinates: metres, origin = centre of Siban's plot, x = east, z = south.
// ---------------------------------------------------------------------------

export type { CityData };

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
  controls.minDistance = 8; // from the surface under the cursor (see surfaceZoom.ts)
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

  // ---------- ground + real surroundings (shared with the Siban explorer) ----------
  const groundTex = T.grassTexture();
  groundTex.repeat.set(260, 260);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), track(new THREE.MeshStandardMaterial({ map: groundTex, color: 0xd9d0ad, roughness: 1 })));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const sur = buildSurroundings(data);
  scene.add(sur.group);
  nightMats.push(...sur.nightMats);
  const { sideMesh, capMesh } = sur;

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
  beam.userData.floats = true; // a light beam above the roof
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
  for (const l of sur.labels) {
    if (l.kind === 'bldg') addLabel(`${esc(l.name)}${l.approx ? '<i>≈</i>' : ''}`, l.approx ? 'is-approx' : '', l.pos, 'bldg', l.range);
    else if (l.kind === 'area') addLabel(esc(l.name), `is-area k-${l.sub}`, l.pos, 'area', l.range);
    else addLabel(esc(l.name), 'is-gate', l.pos, 'gate', l.range);
  }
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
  let down: { x: number; y: number } | null = null;
  let pendingHover: PointerEvent | null = null;
  const interrupt = () => { anim = null; };
  const PRESET_KEYS: Record<string, CityPreset> = { Digit1: 'siban', Digit2: 'tapas', Digit3: 'cbd', Digit4: 'river', Digit5: 'eastgate', Digit0: 'overview' };
  const nav = createKeyboardNav({
    container, dom, camera, controls,
    bounds: { minX: -5000, maxX: 3500, minZ: -4000, maxZ: 4000 },
    // a quick tap on Space toggles between Siban and the whole-city overview
    onSpaceTap: () => goto(current === 'siban' ? 'overview' : 'siban'),
    onSpaceHold: (held) => hooks.onSpace?.(held),
    onFocusChange: (f) => hooks.onFocusChange?.(f),
    onInteract: interrupt,
    zoom: (a) => zoom.zoomBy(a),
    onKey: (code) => {
      if (PRESET_KEYS[code]) { goto(PRESET_KEYS[code]); return true; }
      if (code === 'KeyL') { setLabels(!labelsOn); return true; }
      if (code === 'KeyN') { setTimeOfDay(mode === 'day' ? 'dusk' : 'day'); return true; }
      if (code === 'KeyH' || code === 'Slash') { hooks.onHelp?.(); return true; }
      if (code === 'Enter' && current === 'siban') { hooks.onSiban?.(); return true; }
      return false;
    },
  });

  const onPointerDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; interrupt(); };
  const onPointerMove = (e: PointerEvent) => { pendingHover = e; };
  const onPointerUp = (e: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6 || nav.spaceHeld) return;
    hooks.onSelect?.(pick(e.clientX, e.clientY));
  };
  const onLeave = () => { pendingHover = null; hooks.onHover?.(null); };
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointerleave', onLeave);
  // scroll / pinch / Z-X zoom toward the surface under the pointer
  const zoom = createSurfaceZoom({
    camera, controls, dom, scene,
    surfaces: () => [...sibanPick, sideMesh, capMesh, ground],
    groundY: 0, groundClearance: 2,
    bounds: { minX: -5000, maxX: 3500, minZ: -4000, maxZ: 4000 },
    onInteract: interrupt,
  });

  function setLabels(on: boolean) { labelsOn = on; hooks.onLabels?.(on); }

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
    nav.update(dt);
    zoom.update(dt);
    // near plane follows the zoom: close-ups at street level stay sharp
    const nearWanted = Math.max(0.5, Math.min(2, controls.getDistance() * 0.02));
    if (Math.abs(camera.near - nearWanted) / camera.near > 0.15) { camera.near = nearWanted; camera.updateProjectionMatrix(); }
    sur.update(dt);
    controls.update();
    if (pendingHover && !down) {
      const e = pendingHover; pendingHover = null;
      const info = pick(e.clientX, e.clientY);
      dom.style.cursor = nav.spaceHeld ? 'grab' : info ? 'pointer' : '';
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
  // DEV: target for the verify-3d checker (src/dev/check3d.ts)
  if (import.meta.env.DEV) (window.__check3dTargets ??= new Map()).set('city', () => ({
    scene, camera, renderer, controls, labels: labelLayer, groundY: 0,
    render: () => { controls.update(); updateLabels(); renderer.render(scene, camera); },
  }));

  return {
    goto,
    setTimeOfDay,
    setLabels,
    get mode() { return mode; },
    get labels() { return labelsOn; },
    focus() { nav.focus(); },
    dispose() {
      disposed = true;
      if (import.meta.env.DEV) window.__check3dTargets?.delete('city');
      zoom.dispose();
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onLeave);
      nav.dispose();
      sur.dispose();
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
