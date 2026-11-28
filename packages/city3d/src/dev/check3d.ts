// DEV-only automated checks for the 3D scenes (explorer, GIFT City map, dollhouse).
// Run from the browser console or a browser tool:  await __check3d.run('explorer')
// Used by the verify-3d skill. Import @austial/city3d/dev only behind `import.meta.env.DEV`,
// so production builds leave it out.
import * as THREE from 'three';
import { exportBuildingGlb, type ExportOptions } from './exportGltf';
import type { Building } from '../building';

export type { CheckTarget } from '../checkTarget';
import type { CheckTarget } from '../checkTarget';

type Issue = { check: string; msg: string; at?: string };
export interface Report {
  target: string;
  pass: boolean;
  errors: Issue[];
  warnings: Issue[];
  stats: Record<string, number | string>;
}

// Scenes register themselves (DEV only) without importing this module:
//   (window.__check3dTargets ??= new Map()).set('explorer', () => ({ scene, camera, renderer, render, ... }))
const targets = (window.__check3dTargets ??= new Map<string, () => CheckTarget>());

// ---------------------------------------------------------------- text audit
// Canvas-drawn text (signs, plates, labels baked into textures) is checked as it is drawn:
// any fillText whose glyphs run past the canvas edge is recorded with its text.
export interface TextIssue { text: string; font: string; overflowPx: number; canvas: string }
const textIssues: TextIssue[] = [];
let textAuditOn = false;
export function installTextAudit() {
  if (textAuditOn) return;
  textAuditOn = true;
  const proto = CanvasRenderingContext2D.prototype;
  const fill = proto.fillText;
  proto.fillText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number) {
    try {
      const m = this.measureText(text);
      const w = maxWidth !== undefined ? Math.min(m.width, maxWidth) : m.width;
      const left = x - m.actualBoundingBoxLeft, right = x + m.actualBoundingBoxRight;
      const top = y - m.actualBoundingBoxAscent, bottom = y + m.actualBoundingBoxDescent;
      const cw = this.canvas.width, ch = this.canvas.height;
      // text measured in canvas units; transforms (scale/rotate) are rare here, so map through the matrix
      const t = this.getTransform();
      const xs = [left, right].map((px) => t.a * px + t.e), ys = [top, bottom].map((py) => t.d * py + t.f);
      const over = Math.max(0, -Math.min(...xs), Math.max(...xs) - cw, -Math.min(...ys), Math.max(...ys) - ch);
      if (over > 1.5 && w > 0 && String(text).trim()) {
        textIssues.push({ text: String(text), font: this.font, overflowPx: Math.round(over), canvas: `${cw}×${ch}` });
      }
    } catch { /* measuring must never break drawing */ }
    return fill.call(this, text, x, y, maxWidth as number);
  } as typeof proto.fillText;
}

// ---------------------------------------------------------------- helpers
const box = new THREE.Box3();
const v3 = new THREE.Vector3();
const describe = (o: THREE.Object3D) => {
  const path: string[] = [];
  for (let p: THREE.Object3D | null = o; p && path.length < 4; p = p.parent) path.unshift(p.name || p.userData.kind || p.type);
  const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
  const col = m && !Array.isArray(m) && m.color ? ` #${m.color.getHexString()}` : '';
  return path.join(' › ') + col;
};
const fmt = (v: THREE.Vector3) => `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`;
function visibleChain(o: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
function flagged(o: THREE.Object3D, key: string) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData[key]) return true;
  return false;
}
const lum = (c: number[]) => {
  const f = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const rgba = (s: string) => (s.match(/[\d.]+/g) || []).map(Number);

// motion snapshots from the previous run of each target (for speed / teleport checks)
const lastPos = new Map<string, { t: number; pos: Map<string, THREE.Vector3> }>();

// ---------------------------------------------------------------- run
export async function run(name: string, opts: { maxSpeed?: number; sample?: number } = {}): Promise<Report> {
  const get = targets.get(name);
  if (!get) throw new Error(`no 3D target "${name}" — open it first. Registered: ${[...targets.keys()].join(', ') || 'none'}`);
  const T = get();
  const { scene, camera, renderer } = T;
  const groundY = T.groundY ?? 0;
  const errors: Issue[] = [], warnings: Issue[] = [];
  const err = (check: string, msg: string, at?: string) => errors.push({ check, msg, at });
  const warn = (check: string, msg: string, at?: string) => warnings.push({ check, msg, at });
  const stats: Record<string, number | string> = {};

  T.render();
  scene.updateMatrixWorld(true);

  // ---------- 1. rendering ----------
  const gl = renderer.getContext();
  if (gl.isContextLost()) err('render', 'WebGL context is lost');
  stats.drawCalls = renderer.info.render.calls;
  stats.triangles = renderer.info.render.triangles;
  stats.programs = renderer.info.programs?.length ?? 0;
  if (renderer.info.render.calls > 2500) warn('render', `${renderer.info.render.calls} draw calls in one frame (merge or instance meshes; budget ~2500)`);
  {
    const W = 160, H = 100;
    const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace });
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    const px = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    renderer.setRenderTarget(prev);
    rt.dispose();
    T.render();
    const counts = new Map<number, number>();
    let lsum = 0;
    for (let i = 0; i < px.length; i += 4) {
      const key = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);
      counts.set(key, (counts.get(key) || 0) + 1);
      lsum += lum([px[i], px[i + 1], px[i + 2]]);
    }
    const top = Math.max(...counts.values()) / (W * H);
    const mean = lsum / (W * H);
    stats.distinctColours = counts.size;
    stats.meanLuminance = +mean.toFixed(3);
    if (counts.size < 12 || top > 0.97) err('render', `frame is (nearly) blank: ${counts.size} colours, ${(top * 100).toFixed(0)}% one colour`);
    else if (mean < 0.02) err('render', `frame is almost black (mean luminance ${mean.toFixed(3)})`);
    else if (mean > 0.95) err('render', `frame is blown out (mean luminance ${mean.toFixed(3)})`);
  }

  // ---------- 2. scene integrity ----------
  const meshes: THREE.Mesh[] = [];
  let hiddenByOpacity = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !visibleChain(m)) return;
    // pick-only meshes (glTF pickOnly, data pick volumes) are never drawn
    const ms = Array.isArray(m.material) ? m.material : [m.material];
    if (ms.every((x) => x && x.visible === false)) return;
    meshes.push(m);
    const g = m.geometry;
    const pos = g?.attributes?.position;
    if (!pos || pos.count === 0) { err('geometry', 'mesh with empty geometry', describe(m)); return; }
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingSphere || !Number.isFinite(g.boundingSphere.radius)) err('geometry', 'geometry has NaN/infinite vertices', describe(m));
    const s = m.getWorldScale(v3);
    if (!Number.isFinite(s.x + s.y + s.z) || Math.abs(s.x * s.y * s.z) < 1e-9) err('geometry', `degenerate scale ${fmt(s)}`, describe(m));
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (!mat) { err('material', 'mesh without a material', describe(m)); continue; }
      const mm = mat as THREE.MeshStandardMaterial;
      if (mm.visible !== false && mm.transparent && mm.opacity <= 0.01) hiddenByOpacity++;
      for (const key of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap'] as const) {
        const tex = mm[key] as THREE.Texture | null | undefined;
        if (!tex) continue;
        const img = tex.image as { width?: number; height?: number } | undefined;
        if (!img || !img.width || !img.height) warn('texture', `${key} not loaded yet (no image)`, describe(m));
      }
    }
  });
  stats.visibleMeshes = meshes.length;
  if (hiddenByOpacity) warn('material', `${hiddenByOpacity} visible meshes drawn at opacity 0 (hide them instead: costs draw calls)`);

  // ---------- 3. placement / physics ----------
  // Support model: an object rests on the ground, on something below it (ray), or touches
  // something beside it (a sign on a wall, a pier under a beam). Mark intentional floaters
  // (sky, clouds, beams of light, hover markers) with userData.floats = true, and
  // deliberately buried parts (basements) with userData.belowGround = true.
  // every instance of an InstancedMesh is its own box (trees, fins, balconies support things too);
  // `sampled` marks the boxes that get the floating test (all plain meshes, a few instances each)
  const boxes: { m: THREE.Mesh; b: THREE.Box3; inst?: number; sampled: boolean }[] = [];
  const im4 = new THREE.Matrix4();
  for (const m of meshes) {
    const im = m as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const n = Math.min(im.count, 8000), every = Math.max(1, Math.floor(n / 25));
      for (let i = 0; i < n; i++) {
        im.getMatrixAt(i, im4);
        const b = m.geometry.boundingBox!.clone().applyMatrix4(im4.premultiply(m.matrixWorld));
        if (Number.isFinite(b.min.x + b.max.x)) boxes.push({ m, b, inst: i, sampled: i % every === 0 });
      }
      continue;
    }
    const b = new THREE.Box3().setFromObject(m);
    if (!Number.isFinite(b.min.x + b.max.x)) continue;
    boxes.push({ m, b, sampled: true });
  }
  const sizeOf = (b: THREE.Box3) => b.getSize(v3).clone();
  const near = (a: THREE.Box3, pad: number) => {
    const ap = a.clone().expandByScalar(pad);
    return boxes.some(({ b }) => b !== a && ap.intersectsBox(b) && !b.containsBox(ap));
  };
  const ray = new THREE.Raycaster();
  const solids = [...new Set(boxes.filter(({ b }) => sizeOf(b).y > 0.02 || sizeOf(b).x * sizeOf(b).z > 1).map(({ m }) => m))];
  const cap = opts.sample ?? 1500;
  const tested = boxes.filter((x) => x.sampled);
  const pick = tested.length > cap ? tested.filter((_, i) => i % Math.ceil(tested.length / cap) === 0) : tested;
  let floating = 0, buried = 0;
  const floatList: string[] = [], buryList: string[] = [];
  for (const { m, b, inst } of pick) {
    const at = inst === undefined ? '' : ` [instance ${inst}]`;
    const sz = sizeOf(b);
    if (sz.x > 400 || sz.z > 400) continue; // terrain, sky domes, water sheets
    if (flagged(m, 'floats') || m.userData.kind === 'ground') continue;
    if (b.max.y < groundY - 0.5 && !flagged(m, 'belowGround')) {
      buried++;
      if (buryList.length < 12) buryList.push(`${describe(m)}${at} top y=${b.max.y.toFixed(2)} at ${fmt(b.getCenter(v3))}`);
      continue;
    }
    if (b.min.y <= groundY + 0.25) continue; // on the ground
    if (near(b, 0.12)) continue; // touching a neighbour (wall, pier, slab)
    const c = b.getCenter(v3);
    ray.set(new THREE.Vector3(c.x, b.min.y + 0.01, c.z), new THREE.Vector3(0, -1, 0));
    ray.far = 0.35;
    const hit = ray.intersectObjects(solids, false).find((h) => h.object !== m || (inst !== undefined && h.instanceId !== inst));
    if (hit) continue;
    floating++;
    if (floatList.length < 12) floatList.push(`${describe(m)}${at} bottom y=${b.min.y.toFixed(2)} at ${fmt(c)} size ${fmt(sz)}`);
  }
  stats.placementChecked = pick.length;
  if (buried) err('physics', `${buried} object(s) wholly below the ground (mark real basements userData.belowGround)`, buryList.join('\n'));
  if (floating) warn('physics', `${floating} object(s) with nothing under or beside them (floating?) — confirm each in a screenshot`, floatList.join('\n'));

  // motion: compare with the previous run of this target
  {
    const now = performance.now();
    const pos = new Map<string, THREE.Vector3>();
    boxes.forEach(({ m, b, inst }) => {
      if (inst === undefined) pos.set(m.uuid, m.getWorldPosition(new THREE.Vector3()));
      else if ((m as THREE.InstancedMesh).count <= 3000) pos.set(`${m.uuid}#${inst}`, b.getCenter(new THREE.Vector3())); // cars, lift cars
    });
    const prev = lastPos.get(name);
    if (prev) {
      const dt = (now - prev.t) / 1000;
      const maxSpeed = opts.maxSpeed ?? 45; // m/s: cars, lifts, people movers stay well under this
      let moved = 0, fastest = 0;
      const fast: string[] = [];
      for (const [id, p] of pos) {
        const q = prev.pos.get(id);
        if (!q) continue;
        const d = p.distanceTo(q);
        if (d < 1e-3) continue;
        moved++;
        const sp = d / dt;
        fastest = Math.max(fastest, sp);
        if (sp > maxSpeed && fast.length < 8) {
          const [uid, inst] = id.split('#');
          const o = scene.getObjectByProperty('uuid', uid);
          fast.push(`${o ? describe(o) : uid}${inst ? ` [instance ${inst}]` : ''} moved ${d.toFixed(1)} m in ${dt.toFixed(1)} s`);
        }
      }
      stats.movingObjects = moved;
      stats.fastestMps = +fastest.toFixed(1);
      if (fast.length) err('physics', `objects moving faster than ${maxSpeed} m/s or teleporting`, fast.join('\n'));
    } else stats.motion = 'baseline taken — run again after ~2 s to check moving objects';
    lastPos.set(name, { t: now, pos });
  }

  // ---------- 4. camera & controls ----------
  if (camera.near <= 0) err('camera', `near plane ${camera.near}`);
  const depth = camera.far / camera.near;
  stats.depthRatio = Math.round(depth);
  if (depth > 1e6) warn('camera', `far/near = ${Math.round(depth)} — expect z-fighting on coplanar faces`);
  if (camera.position.y < groundY + 0.3 && !flagged(scene, 'allowCameraBelow')) err('camera', `camera is under the ground (y=${camera.position.y.toFixed(2)})`);
  if (T.controls) {
    // scene.userData.allowCameraBelow: a view that deliberately looks up from under a see-through ground
    const c = T.controls;
    if (!(c.minDistance > 0)) warn('camera', 'controls.minDistance is 0: the camera can zoom inside objects');
    if (!Number.isFinite(c.maxDistance)) warn('camera', 'controls.maxDistance is unbounded: the user can zoom out to nothing');
    if (c.maxPolarAngle > Math.PI / 2 + 0.02 && !flagged(scene, 'allowCameraBelow')) warn('camera', `controls.maxPolarAngle ${(c.maxPolarAngle * 180 / Math.PI).toFixed(0)}°: the camera can orbit below the ground`);
  }

  // ---------- 5. text ----------
  stats.canvasTextOverflows = textIssues.length;
  if (textIssues.length) {
    const uniq = [...new Map(textIssues.map((t) => [t.text + t.canvas, t])).values()].slice(0, 15);
    err('text', `${textIssues.length} canvas text draw(s) run past their texture edge (clipped sign text)`,
      uniq.map((t) => `"${t.text}" ${t.font} on ${t.canvas}, ${t.overflowPx}px over`).join('\n'));
  }
  if (T.labels) {
    const vw = innerWidth, vh = innerHeight;
    const shown = [...T.labels.querySelectorAll<HTMLElement>(':scope > *')].filter((el) => {
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.01 && el.textContent?.trim();
    });
    stats.labelsShown = shown.length;
    const rects = shown.map((el) => ({ el, r: el.getBoundingClientRect() }));
    const small: string[] = [], faint: string[] = [], clipped: string[] = [], lowContrast: string[] = [];
    for (const { el, r } of rects) {
      const cs = getComputedStyle(el);
      const name = el.textContent!.trim().slice(0, 40);
      if (parseFloat(cs.fontSize) < 10) small.push(`${name} (${cs.fontSize})`);
      let op = 1;
      for (let p: HTMLElement | null = el; p; p = p.parentElement) op *= +getComputedStyle(p).opacity;
      if (op < 0.4) faint.push(`${name} (opacity ${op.toFixed(2)})`);
      const vis = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      if (r.width * r.height > 0 && vis / (r.width * r.height) < 0.7) clipped.push(name);
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible') clipped.push(`${name} (text truncated)`);
      const fg = rgba(cs.color), bg = rgba(cs.backgroundColor);
      if (bg.length >= 3 && (bg[3] ?? 1) >= 0.6) {
        const a = lum(fg), b = lum(bg);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < 4.5) lowContrast.push(`${name} (${ratio.toFixed(1)}:1)`);
      } else if (!cs.textShadow || cs.textShadow === 'none') {
        lowContrast.push(`${name} (no background or shadow: legibility depends on the scene behind)`);
      }
    }
    const overlaps: string[] = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i].r, b = rects[j].r;
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const minA = Math.min(a.width * a.height, b.width * b.height);
      if (minA > 0 && (ix * iy) / minA > 0.35) overlaps.push(`"${rects[i].el.textContent!.trim().slice(0, 30)}" × "${rects[j].el.textContent!.trim().slice(0, 30)}"`);
    }
    if (small.length) err('text', `${small.length} label(s) under 10px`, small.slice(0, 10).join('\n'));
    if (faint.length) warn('text', `${faint.length} label(s) nearly transparent`, faint.slice(0, 10).join('\n'));
    if (clipped.length) warn('text', `${clipped.length} label(s) cut off by the screen edge or truncated`, clipped.slice(0, 10).join('\n'));
    if (lowContrast.length) warn('text', `${lowContrast.length} label(s) below 4.5:1 contrast`, lowContrast.slice(0, 10).join('\n'));
    if (overlaps.length) warn('text', `${overlaps.length} label pair(s) overlap by more than a third`, overlaps.slice(0, 10).join('\n'));
  }

  const report: Report = { target: name, pass: errors.length === 0, errors, warnings, stats };
  return report;
}

/** human-readable report for a console / browser tool */
export function format(r: Report) {
  const lines = [`3D check · ${r.target} · ${r.pass ? 'PASS' : 'FAIL'} · ${r.errors.length} error(s), ${r.warnings.length} warning(s)`];
  lines.push('stats: ' + Object.entries(r.stats).map(([k, v]) => `${k}=${v}`).join(' '));
  for (const [tag, list] of [['ERROR', r.errors], ['warn', r.warnings]] as const) {
    for (const i of list) lines.push(`${tag} [${i.check}] ${i.msg}${i.at ? '\n    ' + i.at.split('\n').join('\n    ') : ''}`);
  }
  return lines.join('\n');
}

export function clearTextIssues() { textIssues.length = 0; }

// ---------------------------------------------------------------- camera angle search
// Finds the camera offset that best shows a thing: samples its centre and 8 points on a
// circle of radius r, ray-casts each from candidate cameras round it (every 10° of azimuth,
// 8 elevations, 3 distances) through the visible scene, and scores visibility (glass and
// nets block 35 %, instanced trees/fins 60 %), closeness to the preferred elevation, distance
// from towers, and an optional facing direction. Use the top result's `off` as the view offset.
export interface ViewQuery {
  /** world point to frame (scene coordinates) */
  at: [number, number, number];
  /** radius of the thing (m) — sets the distance */
  r: number;
  /** preferred elevation (deg), default 34 */
  el?: number;
  /** horizontal direction the camera should come from, e.g. [1, 0] = from +x (east) */
  face?: [number, number];
}
export function findView(name: string, q: ViewQuery) {
  const get = targets.get(name);
  if (!get) throw new Error(`no 3D target "${name}"`);
  const { scene, camera } = get();
  scene.updateMatrixWorld(true);
  const occ: THREE.Object3D[] = [], towers: THREE.Box3[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !visibleChain(m) || m.userData.kind === 'ground') return;
    const mat = m.material as THREE.ShaderMaterial;
    if (mat && !Array.isArray(mat) && mat.uniforms?.sunPosition) return; // sky
    occ.push(m);
    if (m.userData.kind === 'tower') towers.push(new THREE.Box3().setFromObject(m).expandByScalar(3));
  });
  const ray = new THREE.Raycaster();
  const weight = (h: THREE.Intersection) => {
    const m = (h.object as THREE.Mesh).material as THREE.Material;
    if (m && !Array.isArray(m) && m.transparent && m.opacity < 0.6) return 0.35;
    return (h.object as THREE.InstancedMesh).isInstancedMesh ? 0.6 : 1;
  };
  const t = new THREE.Vector3(...q.at);
  const pts = [t.clone().setY(t.y + 0.6)];
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; pts.push(new THREE.Vector3(t.x + Math.cos(a) * q.r * 0.55, t.y + 0.6, t.z + Math.sin(a) * q.r * 0.55)); }
  const base = (q.r / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * 1.2;
  const res: { off: number[]; az: number; el: number; vis: number; clear: number; score: number }[] = [];
  const cam = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let az = 0; az < 360; az += 10) for (const el of [16, 22, 28, 34, 40, 48, 56, 66]) for (const k of [0.85, 1, 1.25]) {
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el), d = base * k;
    cam.set(t.x + Math.cos(e) * Math.cos(a) * d, t.y + Math.sin(e) * d, t.z + Math.cos(e) * Math.sin(a) * d);
    if (cam.y < 3 || towers.some((b) => b.containsPoint(cam))) continue;
    let seen = 0;
    for (const p of pts) {
      dir.copy(p).sub(cam); const len = dir.length(); dir.normalize();
      ray.set(cam, dir); ray.far = len - 1.2;
      let block = 0; for (const h of ray.intersectObjects(occ, false)) block = Math.max(block, weight(h));
      seen += 1 - block;
    }
    const vis = seen / pts.length;
    let clear = Infinity; for (const b of towers) clear = Math.min(clear, b.distanceToPoint(cam));
    let score = vis * 100 - Math.abs(el - (q.el ?? 34)) * 0.35 - Math.abs(k - 1) * 6 - (clear < 6 ? (6 - clear) * 3 : 0);
    if (q.face) { const f = new THREE.Vector3(q.face[0], 0, q.face[1]).normalize(); score += f.dot(cam.clone().sub(t).setY(0).normalize()) * 14; }
    res.push({ off: cam.clone().sub(t).toArray().map((v) => +v.toFixed(1)), az, el, vis: +vis.toFixed(2), clear: Math.round(clear), score: +score.toFixed(1) });
  }
  return res.sort((x, y) => y.score - x.score).slice(0, 5);
}

export function exposeCheck3d() {
  window.__check3d = {
    run: async (name: string, opts?: Parameters<typeof run>[1]) => format(await run(name, opts)),
    json: run,
    targets: () => [...targets.keys()],
    textIssues: () => [...textIssues],
    clearTextIssues,
    /** the three.js module the scenes use (for console experiments) */
    THREE,
    /** best camera offsets to show a thing: findView('explorer', { at: [x, y, z], r: 8, face: [1, 0] }) */
    findView,
    /** the explorer's model as a GLB (base64), in the glTF naming convention — see exportBuildingGlb */
    exportGlb: async (opts?: ExportOptions) => {
      const xp = (window as unknown as { __xp?: { _debug: { model: { root: THREE.Object3D; pickables: THREE.Object3D[] } }; building: Building } }).__xp;
      if (!xp) throw new Error('no explorer on this page');
      const buf = await exportBuildingGlb(xp._debug.model.root, xp.building, { ...opts, pickables: xp._debug.model.pickables });
      let bin = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    },
  };
}
