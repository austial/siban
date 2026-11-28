import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildSurroundings, type CityData } from './surroundings';
import { createKeyboardNav } from './keyboardNav';
import { createSurfaceZoom } from './surfaceZoom';
import * as T from './textures';
import { assertBuilding, indexBuilding, type Building, type CityModelContext } from './building';
import { DEV } from './env';
import type {} from './checkTarget';

// ---------------------------------------------------------------------------
// City map: real footprints, roads, river and metro from OpenStreetMap (city data built by
// tools/scripts/build_giftcity.py), with one building shown on its actual plot.
// Coordinates: metres, origin = centre of the building's plot, x = east, z = south.
// ---------------------------------------------------------------------------

export type { CityData };

export interface BuildingInfo {
  name: string;
  height: number;
  kind: string;
  approx: boolean;
  /** the featured building itself */
  site?: boolean;
}

export type CityPreset = string;

/** where a preset looks: a named area label, a named OSM building, a gate, or a point (scene metres) */
export type PresetTarget = { label: string } | { building: string } | { gate: string } | { xyz: [number, number, number] };
export interface CityPresetDef {
  label: string;
  target: PresetTarget;
  /** camera offset from the target */
  offset: [number, number, number];
  /** used when the named target is missing from the data */
  fallback?: [number, number, number];
}
export interface CityMapOptions {
  /** extra camera presets (the building's own preset is its id) */
  presets?: Record<string, CityPresetDef>;
  /** digit keys → preset ids; default: Digit1 = the building */
  presetKeys?: Record<string, string>;
  /** the preset Space toggles to from the building (default 'overview' when present) */
  overview?: string;
}

export interface CityHooks {
  onHover?: (info: BuildingInfo | null) => void;
  onSelect?: (info: BuildingInfo | null) => void;
  /** the featured building was clicked (its label or Enter on its preset) */
  onSite?: () => void;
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

/** Get the featured site from city data (written as `siban` by older data files). */
export function siteOf(data: CityData) {
  return (data as CityData & { site?: CityData['siban'] }).site ?? data.siban;
}

export function createCityMap(container: HTMLElement, data: CityData, building: Building, hooks: CityHooks = {}, options: CityMapOptions = {}) {
  assertBuilding(building);
  const B = building;
  const SITE = siteOf(data);
  const ROOF_Y = B.roofY;
  const SITE_ID = B.id;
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

  // ---------- ground + real surroundings (shared with the building explorer) ----------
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

  // ---------- the building: its low-detail model on its plot ----------
  const ctx: CityModelContext = { renderer, data, track, night: (mat, day, night) => nightMats.push({ mat, day, night }) };
  const site = (B.createCityModel ?? defaultCityModel)(ctx, B);
  const sitePick = site.pickables;
  sitePick.forEach((m) => (m.userData.site = true));
  site.group.rotation.y = -SITE.angle;
  site.group.position.set(SITE.center[0], 0, SITE.center[1]);
  scene.add(site.group);

  // highlight: plot outline, pulsing ring, beacon
  const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x19c3f0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(track(new THREE.RingGeometry(96, 102, 96)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 1;
  scene.add(ring);
  {
    const pts = SITE.plot.map(([x, z]) => new THREE.Vector3(x, 1.2, z));
    const line = new THREE.LineLoop(track(new THREE.BufferGeometry().setFromPoints(pts)), track(new THREE.LineBasicMaterial({ color: 0x19c3f0 })));
    scene.add(line);
  }
  const beamMat = track(new THREE.MeshBasicMaterial({ color: 0x5fdcff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
  const beam = new THREE.Mesh(track(new THREE.CylinderGeometry(4, 4, 420, 24, 1, true)), beamMat);
  beam.position.set(0, ROOF_Y + 210, 0);
  beam.userData.floats = true; // a light beam above the roof
  scene.add(beam);

  // ---------- labels ----------
  type Lab = { el: HTMLElement; pos: THREE.Vector3; kind: 'site' | 'bldg' | 'area' | 'gate'; range: number };
  const labels: Lab[] = [];
  const addLabel = (html: string, cls: string, pos: THREE.Vector3, kind: Lab['kind'], range: number) => {
    const el = document.createElement('div');
    el.className = `city-label ${cls}`;
    el.innerHTML = html;
    labelLayer.appendChild(el);
    labels.push({ el, pos, kind, range });
    return el;
  };
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  const siteLabel = addLabel(B.city?.labelHtml ?? `<span>${esc(B.name)}</span>`, 'is-site', new THREE.Vector3(0, PARAPET_Y() + 14, 0), 'site', 1e9);
  siteLabel.addEventListener('click', () => hooks.onSite?.());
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
      let show = l.kind === 'site' || (labelsOn && d < l.range);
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
  const resolve = (t: PresetTarget, fb?: [number, number, number]) =>
    ('label' in t ? labelPos(t.label) : 'building' in t ? centroidOf(t.building) : 'gate' in t ? gatePos(t.gate) : new THREE.Vector3(...t.xyz))
    ?? new THREE.Vector3(...(fb ?? [0, 0, 0]));
  const sv = B.city?.view ?? { target: [0, ROOF_Y * 0.38, 0], offset: [-230, 170, 300] };
  const PRESETS: Record<CityPreset, { target: THREE.Vector3; offset: THREE.Vector3 }> = {
    [SITE_ID]: { target: new THREE.Vector3(...sv.target), offset: new THREE.Vector3(...sv.offset) },
  };
  for (const [id, p] of Object.entries(options.presets ?? {})) PRESETS[id] = { target: resolve(p.target, p.fallback), offset: new THREE.Vector3(...p.offset) };
  const OVERVIEW = options.overview ?? (PRESETS.overview ? 'overview' : SITE_ID);
  let anim: { t: number; dur: number; p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3 } | null = null;
  function flyTo(pos: THREE.Vector3, target: THREE.Vector3, dur = 1.8) {
    anim = { t: 0, dur, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone() };
  }
  let current: CityPreset = SITE_ID;
  function goto(p: CityPreset, dur = 1.8) {
    const pr = PRESETS[p];
    if (!pr) return;
    current = p;
    flyTo(pr.target.clone().add(pr.offset), pr.target, dur);
  }
  const start = PRESETS[SITE_ID];
  camera.position.copy(start.target).add(new THREE.Vector3(-900, 900, 1300));
  controls.target.copy(start.target);
  controls.update();
  goto(SITE_ID, 2.6);

  // ---------- picking ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(cx: number, cy: number): BuildingInfo | null {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...sitePick, sideMesh, capMesh], false)[0];
    if (!hit) return null;
    if (hit.object.userData.site) return { name: B.name, height: Math.round(ROOF_Y), kind: B.city?.kind ?? 'Building', approx: false, site: true };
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
  const PRESET_KEYS: Record<string, CityPreset> = options.presetKeys ?? { Digit1: SITE_ID, ...(PRESETS.overview ? { Digit0: 'overview' } : {}) };
  const nav = createKeyboardNav({
    container, dom, camera, controls,
    bounds: { minX: -5000, maxX: 3500, minZ: -4000, maxZ: 4000 },
    // a quick tap on Space toggles between the building and the whole-city overview
    onSpaceTap: () => goto(current === SITE_ID ? OVERVIEW : SITE_ID),
    onSpaceHold: (held) => hooks.onSpace?.(held),
    onFocusChange: (f) => hooks.onFocusChange?.(f),
    onInteract: interrupt,
    zoom: (a) => zoom.zoomBy(a),
    onKey: (code) => {
      if (PRESET_KEYS[code]) { goto(PRESET_KEYS[code]); return true; }
      if (code === 'KeyL') { setLabels(!labelsOn); return true; }
      if (code === 'KeyN') { setTimeOfDay(mode === 'day' ? 'dusk' : 'day'); return true; }
      if (code === 'KeyH' || code === 'Slash') { hooks.onHelp?.(); return true; }
      if (code === 'Enter' && current === SITE_ID) { hooks.onSite?.(); return true; }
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
    surfaces: () => [...sitePick, sideMesh, capMesh, ground],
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
  // DEV: target for the verify-3d checker (@austial/city3d/dev)
  if (DEV) (window.__check3dTargets ??= new Map()).set('city', () => ({
    scene, camera, renderer, controls, labels: labelLayer, groundY: 0,
    render: () => { controls.update(); updateLabels(); renderer.render(scene, camera); },
  }));

  return {
    goto,
    /** preset ids, the building's first */
    presets: Object.keys(PRESETS),
    setTimeOfDay,
    setLabels,
    get mode() { return mode; },
    get labels() { return labelsOn; },
    focus() { nav.focus(); },
    dispose() {
      disposed = true;
      if (DEV) window.__check3dTargets?.delete('city');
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

/**
 * Default city-map model: each tower mass extruded from the podium top to the roof with the
 * shared facade texture, the podium as a glazed base, and a parapet. Buildings can supply
 * their own with `createCityModel`.
 */
export function defaultCityModel(ctx: CityModelContext, B: Building) {
  const ix = indexBuilding(B);
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const CX = B.site.center.x, CZ = B.site.center.y;
  const f = T.facadeTextures();
  const facade = ctx.track(new THREE.MeshStandardMaterial({ map: f.map, roughnessMap: f.roughnessMap, roughness: 0.85, emissive: 0xffffff, emissiveMap: f.emissiveMap, emissiveIntensity: 0.05 }));
  ctx.night(facade, 0.05, 1.1);
  const roof = ctx.track(new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.6 }));
  const base = ctx.track(new THREE.MeshStandardMaterial({ color: 0x3b4a57, roughness: 0.2, metalness: 0.4, emissive: 0xffc98a, emissiveIntensity: 0.05 }));
  ctx.night(base, 0.05, 1.2);
  const parapet = ctx.track(new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.8 }));
  const box = (x: [number, number], z: [number, number], y0: number, y1: number, mat: THREE.Material | THREE.Material[], tile = false) => {
    const w = x[1] - x[0], d = z[1] - z[0], h = y1 - y0;
    const g = ctx.track(new THREE.BoxGeometry(w, h, d));
    if (tile) {
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let fi = 0; fi < 6; fi++) for (let k = 0; k < 4; k++) {
        const i = fi * 4 + k;
        uv.setXY(i, (uv.getX(i) * dims[fi][0]) / T.FACADE_TILE.w, (uv.getY(i) * dims[fi][1]) / T.FACADE_TILE.h);
      }
    }
    const m = new THREE.Mesh(g, mat);
    m.position.set((x[0] + x[1]) / 2 - CX, (y0 + y1) / 2, (z[0] + z[1]) / 2 - CZ);
    m.castShadow = m.receiveShadow = true;
    group.add(m); pickables.push(m);
    return m;
  };
  const podTop = B.podium?.top ?? 0;
  if (B.podium) box(B.podium.rect.x, B.podium.rect.y, 0, podTop, base);
  const lowest = ix.floorsUp.find((fl) => fl.kind === 'residential')?.base ?? podTop;
  for (const ms of B.masses) {
    box(ms.x, ms.y, Math.min(lowest, podTop || lowest), B.roofY, [facade, facade, roof, roof, facade, facade], true);
    box([ms.x[0] - 0.4, ms.x[1] + 0.4], [ms.y[0] - 0.4, ms.y[1] + 0.4], B.roofY, B.roofY + 1.2, parapet);
  }
  return { group, pickables };
}
