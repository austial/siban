import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSurfaceZoom } from '../surfaceZoom';
import { DEV } from '../env';
import type {} from '../checkTarget';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
/** what the dollhouse needs to know about a home type */
export interface DollhouseType {
  id: string;
  name: string;
  /** URL of the brochure plan drawing laid on the floor */
  plan: string;
}
import { buildPlanModel, loadPlan, loadPlanTexture, SLAB, WALL_H, type PlanData } from './planModel';

// ---------------------------------------------------------------------------
// Stand-alone dollhouse view of one home. The model itself (traced from the
// brochure plan) comes from planModel.ts, shared with the building explorer.
// ---------------------------------------------------------------------------

export type LevelView = 'all' | number;

export interface InteriorApi {
  /** Resolves with the level names once the plan has loaded. */
  ready: Promise<string[]>;
  setLevel(v: LevelView): void;
  reset(): void;
  resize(): void;
  dispose(): void;
}

const SIDE_GAP = 2.4; // gap between the two penthouse levels shown side by side

export function createInterior(container: HTMLElement, type: DollhouseType): InteriorApi {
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
  orbit.minDistance = 1; // from the surface under the cursor (see surfaceZoom.ts)
  orbit.maxDistance = 70;
  orbit.screenSpacePanning = true;
  orbit.zoomToCursor = true;

  const world = new THREE.Group();
  scene.add(world);
  // scroll / pinch zoom toward the surface under the pointer
  const worldMeshes = () => { const l: THREE.Object3D[] = []; world.traverse((m) => { if ((m as THREE.Mesh).isMesh) l.push(m); }); return l; };
  const zoom = createSurfaceZoom({ camera, controls: orbit, dom: renderer.domElement, scene, surfaces: worldMeshes, groundY: 0, groundClearance: 0.3 });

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

  // ---- load the traced plan + the drawing ----
  let groups: THREE.Group[] = [];
  let data: PlanData | null = null;
  let model: ReturnType<typeof buildPlanModel> | null = null;
  let view: LevelView = 'all';
  let disposed = false;
  const tex = loadPlanTexture(type.plan, renderer);

  const ready = loadPlan(type.id)
    .then((d) => {
      if (disposed) return [];
      data = d;
      model = buildPlanModel(d, tex);
      groups = model.levels;
      groups.forEach((grp) => world.add(grp));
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
    orbit.maxDistance = Math.max(60, dist * 4);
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

  if (DEV) (window as unknown as Record<string, unknown>).__interior = { camera, orbit, render: () => { orbit.update(); renderer.render(scene, camera); } };
  const v = new THREE.Vector3();
  let raf = 0;
  const clock = new THREE.Clock();
  function loop() {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    zoom.update(Math.min(clock.getDelta(), 0.05));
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
  // DEV: target for the verify-3d checker (@austial/city3d/dev)
  if (DEV) (window.__check3dTargets ??= new Map()).set('interior', () => ({
    scene, camera, renderer, controls: orbit, labels: labelLayer, groundY: 0,
    render: () => { orbit.update(); renderer.render(scene, camera); },
  }));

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
      if (DEV) window.__check3dTargets?.delete('interior');
      zoom.dispose();
      cancelAnimationFrame(raf);
      ro.disconnect();
      orbit.dispose();
      model?.dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      tex.dispose();
      pmrem.dispose();
      try { renderer.dispose(); renderer.forceContextLoss?.(); } catch { /* noop */ }
      renderer.domElement.remove();
      labelLayer.remove();
    },
  };
}
