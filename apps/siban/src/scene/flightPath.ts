import * as THREE from 'three';

// Camera flights that go round buildings instead of through them.
//
// A* over a coarse 3D grid (6 m cells) around the obstacles finds a route; it is then
// pulled tight (each waypoint skips to the farthest point it can see) and smoothed into
// a centripetal Catmull-Rom curve. If the straight line is clear it is used as is.
// Obstacles are boxes: `hard` margin must never be entered, `soft` margin costs extra
// so routes keep a comfortable distance from facades.

export interface FlightOptions {
  /** obstacle volumes, unpadded (towers, podium) */
  boxes: THREE.Box3[];
  /** never closer than this to an obstacle (m) */
  hard?: number;
  /** prefer to stay this far away (m) */
  soft?: number;
  /** lowest flight height */
  floorY?: number;
  cell?: number;
}

export function planFlight(p0: THREE.Vector3, p1: THREE.Vector3, o: FlightOptions): THREE.Curve<THREE.Vector3> {
  const hard = o.hard ?? 2.5, soft = o.soft ?? 8, floorY = o.floorY ?? 3, cell = o.cell ?? 6;
  const hardB = o.boxes.map((b) => b.clone().expandByScalar(hard));
  const softB = o.boxes.map((b) => b.clone().expandByScalar(soft));
  const free = (p: THREE.Vector3) => p.y >= floorY && !hardB.some((b) => b.containsPoint(p));
  const tmp = new THREE.Vector3();
  const segClear = (a: THREE.Vector3, b: THREE.Vector3) => {
    const n = Math.max(2, Math.ceil(a.distanceTo(b) / 1.5));
    for (let i = 1; i < n; i++) if (!free(tmp.lerpVectors(a, b, i / n))) return false;
    return true;
  };
  if (segClear(p0, p1)) return new THREE.LineCurve3(p0.clone(), p1.clone());

  // ---- grid ----
  const lo = new THREE.Vector3(Math.min(p0.x, p1.x), floorY, Math.min(p0.z, p1.z));
  const hi = new THREE.Vector3(Math.max(p0.x, p1.x), Math.max(p0.y, p1.y), Math.max(p0.z, p1.z));
  for (const b of softB) { lo.x = Math.min(lo.x, b.min.x); lo.z = Math.min(lo.z, b.min.z); hi.x = Math.max(hi.x, b.max.x); hi.z = Math.max(hi.z, b.max.z); hi.y = Math.max(hi.y, b.max.y); }
  lo.x -= 60; lo.z -= 60; hi.x += 60; hi.z += 60; hi.y += 30;
  const nx = Math.ceil((hi.x - lo.x) / cell) + 1, ny = Math.ceil((hi.y - lo.y) / cell) + 1, nz = Math.ceil((hi.z - lo.z) / cell) + 1;
  const idx = (i: number, j: number, k: number) => i + nx * (k + nz * j);
  const at = (i: number, j: number, k: number, out = new THREE.Vector3()) => out.set(lo.x + i * cell, lo.y + j * cell, lo.z + k * cell);
  const N = nx * ny * nz;
  const cost = new Float32Array(N); // 0 = blocked, else per-metre weight
  const c = new THREE.Vector3();
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    at(i, j, k, c);
    cost[idx(i, j, k)] = !free(c) ? 0 : softB.some((b) => b.containsPoint(c)) ? 3 : 1;
  }
  const cellOf = (p: THREE.Vector3) => {
    // nearest free cell to p
    const ci = Math.round((p.x - lo.x) / cell), cj = Math.round((p.y - lo.y) / cell), ck = Math.round((p.z - lo.z) / cell);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 4 && best < 0; r++) for (let dj = -r; dj <= r; dj++) for (let dk = -r; dk <= r; dk++) for (let di = -r; di <= r; di++) {
      const i = ci + di, j = cj + dj, k = ck + dk;
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
      const id = idx(i, j, k);
      if (!cost[id]) continue;
      const d = at(i, j, k, c).distanceToSquared(p);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  };
  const s = cellOf(p0), g = cellOf(p1);
  if (s < 0 || g < 0) return overTheTop(p0, p1, o);

  // ---- A* (26-neighbour) ----
  const gScore = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const decode = (id: number) => { const i = id % nx, r = (id - i) / nx, k = r % nz, j = (r - k) / nz; return [i, j, k]; };
  const goal = at(...(decode(g) as [number, number, number]), new THREE.Vector3());
  const heap: [number, number][] = []; // [f, id] binary heap
  const push = (f: number, id: number) => { heap.push([f, id]); let n = heap.length - 1; while (n) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return top; };
  gScore[s] = 0; push(0, s);
  const v = new THREE.Vector3();
  let found = false;
  while (heap.length) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    if (cur === g) { found = true; break; }
    closed[cur] = 1;
    const [ci, cj, ck] = decode(cur);
    for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj && !dk) continue;
      const i = ci + di, j = cj + dj, k = ck + dk;
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
      const id = idx(i, j, k);
      if (!cost[id] || closed[id]) continue;
      // climbing costs a little more than flying level, so routes go round before over
      const step = Math.hypot(di, dj * 1.6, dk) * cell * (cost[id] + cost[cur]) / 2;
      const ng = gScore[cur] + step;
      if (ng >= gScore[id]) continue;
      gScore[id] = ng; came[id] = cur;
      push(ng + at(i, j, k, v).distanceTo(goal), id);
    }
  }
  if (!found) return overTheTop(p0, p1, o);

  // ---- pull tight, then smooth ----
  const cells: THREE.Vector3[] = [];
  for (let id = g; id >= 0; id = came[id]) cells.push(at(...(decode(id) as [number, number, number])));
  cells.reverse();
  const raw = [p0.clone(), ...cells.slice(1, -1), p1.clone()];
  const pts = [raw[0]];
  let i0 = 0;
  while (i0 < raw.length - 1) {
    let j = raw.length - 1;
    while (j > i0 + 1 && !segClear(raw[i0], raw[j])) j--;
    pts.push(raw[j]);
    i0 = j;
  }
  if (pts.length === 2) return new THREE.LineCurve3(pts[0], pts[1]);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  // the smoothed curve can shave a corner; fall back to the tight polyline if it does
  for (let k = 1; k < 80; k++) if (!free(curve.getPointAt(k / 80, tmp)) && !hardB.some((b) => b.containsPoint(p0) || b.containsPoint(p1))) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let n = 1; n < pts.length; n++) path.add(new THREE.LineCurve3(pts[n - 1], pts[n]));
    return path;
  }
  return curve;
}

/** last resort: a high arc whose apex clears every obstacle */
function overTheTop(p0: THREE.Vector3, p1: THREE.Vector3, o: FlightOptions) {
  const top = Math.max(...o.boxes.map((b) => b.max.y)) + 25;
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  // a quadratic Bezier peaks at (p0 + 2c + p1) / 4
  mid.y = 2 * top - (p0.y + p1.y) / 2;
  return new THREE.QuadraticBezierCurve3(p0.clone(), mid, p1.clone());
}
