import type * as THREE from 'three';
import type { CityData, Surroundings } from './surroundings';

// =============================================================================
// The building plugin interface.
//
// Every building shown by @austial/city3d (explorer, city map, dollhouse, tour, and the
// shared React views in @austial/city3d-react) implements `Building`. The views are the
// same for every building; only the values here differ.
//
// Coordinates: "plan" metres, x east, y south, as read off the architect's plans. The
// scene puts the plan point `site.center` at the origin: scene = (x - cx, height, y - cy).
// =============================================================================

export type FloorId = number | string;
export type Side = 'N' | 'S' | 'E' | 'W';
export interface Rect2 { x: [number, number]; y: [number, number] }
export interface XYH { x: number; y: number; h: number }
export interface CameraView { pos: [number, number, number]; target: [number, number, number] }

export interface FloorDef {
  id: FloorId;
  /** full name, e.g. "Floor 12 · Residences" */
  label: string;
  /** text on the floor rail button (default: String(id)) */
  short?: string;
  /** floor-rail group heading, e.g. "Residences"; groups are shown in the order they first appear from the top */
  group: string;
  /** height of the floor slab (m, scene y) */
  base: number;
  height: number;
  /** what the floor is: picks the highlight shape and the default camera height */
  kind: 'basement' | 'podium' | 'residential' | 'roof' | 'other';
  /** dimmed on the rail (e.g. a skip floor with no homes) */
  muted?: boolean;
  /** camera aim height when flying to this floor (default: base) */
  focusY?: number;
  /** brochure plan drawing for the floor panel */
  plan?: string;
  /** a heading and points shown in the floor panel */
  notes?: { title: string; items: string[] };
}

export interface CategoryDef { label: string; color: string }

export interface UnitTypeDef {
  id: string;
  category: string;
  name: string;
  /** brochure plan drawing */
  plan: string;
  /** built-up and carpet area (m²) */
  bup: number;
  rera: number;
  /** [room, size text] */
  rooms: [string, string][];
  blocks?: string;
}

export interface UnitDef {
  id: string;
  typeId: string;
  category: string;
  block: string;
  /** the floor the home starts on */
  floor: number;
  /** every floor the home occupies (duplexes have two) */
  levels: number[];
  /** number on its floor, e.g. "04" */
  no: string;
  /** the facade it faces; the corridor is on the opposite side */
  side: Side;
  corner?: Side;
  /** footprint in plan metres */
  rect: Rect2;
  facing?: string;
  status?: 'available' | 'sold' | 'hold';
  /** the plan drawing is mirrored at this position (its partner across a block's centre line is drawn as is) */
  mirror?: boolean;
  /** the way the entrance faces when it is not the corridor side, e.g. corner homes off the corridor's end */
  entry?: 'n' | 's' | 'e' | 'w';
}

export interface AmenityDef {
  id: string;
  name: string;
  tagline: string;
  color: string;
  image: string;
  gallery: { src: string; caption: string }[];
  summary: string;
  items: string[];
  /** where its hotspot label floats (plan x/y, height) */
  hotspot: XYH;
  /** camera offset from `at` (default: hotspot) for fly-to and the tour — find it with __check3d.findView */
  view: { dx: number; dy: number; dz: number; at?: XYH };
}

/** What the explorer needs from a building's 3D model. */
export interface BuildingModel {
  root: THREE.Object3D;
  /** meshes the pointer can hit; userData.kind is 'tower' | 'podium' | 'balcony' | 'basement' | … */
  pickables: THREE.Object3D[];
  /** the building's own ground plane, if it has one */
  ground?: THREE.Object3D;
  update(dt: number): void;
  /** 0 = day, 1 = night */
  setNight(t: number): void;
  setStructureMode(mode: 'none' | 'basement' | 'lifts' | 'unit'): void;
  /** add the real surroundings (city data) around the model */
  attachSurroundings?(data: CityData): Surroundings & { labels: Surroundings['labels'] };
}

export interface CityModelContext {
  renderer: THREE.WebGLRenderer;
  data: CityData;
  /** register a geometry/material/texture for disposal */
  track<M extends { dispose(): void }>(m: M): M;
  /** register a material whose emissiveIntensity changes between day and night */
  night(mat: THREE.MeshStandardMaterial, day: number, night: number): void;
}

export interface PickHit {
  /** the mesh's userData.kind */
  kind: string | undefined;
  userData: Record<string, unknown>;
  /** hit point in plan metres (x, y) and scene height */
  px: number; py: number; y: number;
  /** the hit face points up */
  upFacing: boolean;
}
export interface PickResult { floor: FloorId; unit?: UnitDef | null; rawFloor?: FloorId }

export interface Building {
  id: string;
  name: string;
  site: {
    /** plan point at the scene origin */
    center: { x: number; y: number };
    /** the whole plot in plan metres */
    envelope: Rect2;
  };
  /** every level, any order; the rail lists them top-down, PageUp/PageDown walk them by height */
  floors: FloorDef[];
  /** top of the roof slab (m) */
  roofY: number;
  /** storey height used to stack duplex levels */
  floorHeight: number;
  /** tower footprints (plan metres) */
  masses: { id: string; x: [number, number]; y: [number, number] }[];
  /** podium / ground floor footprint and its top height */
  podium?: { rect: Rect2; top: number };
  /** block letters floating over the roof */
  blockLabels?: { id: string; x: number; y: number }[];
  categories: Record<string, CategoryDef>;
  unitTypes: Record<string, UnitTypeDef>;
  units: UnitDef[];
  amenities?: AmenityDef[];
  /** tour order: amenity ids, and 'overview' for the home view */
  tour?: string[];
  /** camera presets; `home` is required. Keys 1–6 and 0 map to viewKeys. */
  views: Record<string, CameraView> & { home: CameraView };
  /** order of the view buttons / digit keys, e.g. ['home','north','east','south','west','top','context'] */
  viewKeys?: string[];
  /** cameras for the structure views */
  structureViews?: { basements?: CameraView; lifts?: CameraView };
  /** which optional views exist; a missing feature hides its controls */
  features?: { basements?: boolean; lifts?: boolean; dollhouse?: boolean; tour?: boolean };
  /** the floor PageUp/PageDown start from when nothing is selected */
  defaultFloor?: FloorId;
  /** OpenStreetMap city data (tools/scripts/build_giftcity.py) */
  cityDataUrl?: string;
  /** base URL of traced plan JSON for the dollhouse (default /data/plans/) */
  planBase?: string;

  /** the detailed model for the explorer */
  createModel(renderer: THREE.WebGLRenderer): BuildingModel;
  /** a low-detail model for the city map (default: massing generated from masses + floors) */
  createCityModel?(ctx: CityModelContext): { group: THREE.Object3D; pickables: THREE.Object3D[] };
  /** how it appears on the city map */
  city?: {
    /** HTML of its map label (default: its name) */
    labelHtml?: string;
    /** text when the pointer is over it, e.g. "Mixed-use · 5 blocks · G+35" */
    kind?: string;
    /** camera for the building preset, relative to the building (target + offset) */
    view?: { target: [number, number, number]; offset: [number, number, number] };
  };
  /** custom picking; the default maps the hit height to a floor and the point to a home */
  resolvePick?(hit: PickHit, b: BuildingIndex): PickResult | null;
  /** copy for the shared views */
  ui?: BuildingUI;
}

export interface BuildingUI {
  intro?: { eyebrow: string; title: string; titleEm?: string; lede: string };
  /** under a home's facts: price line */
  priceNote?: string;
  /** small print under a home */
  unitNote?: string;
  /** keyboard guide rows [keys, what] */
  keys?: [string, string][];
  /** logo for the city-map card */
  logo?: string;
  /** one-line address / plot for the city-map card */
  address?: string;
  /** detail line for the city-map card, e.g. "Five connected blocks · G+35" */
  summary?: string;
  /** block letters on the floor-plate diagram (default: blockLabels); x/y in plan metres */
  plateLabels?: { id: string; x: number; y: number }[];
  /** view-button text and tooltip per view id (default: N/E/S/W/Top/Area, home as an icon) */
  viewLabels?: Record<string, { label: string; title: string }>;
  /** short name for a duplex level button in the dollhouse, from the traced level name */
  levelName?(name: string): string;
}

// -----------------------------------------------------------------------------
// Derived lookups every view uses
// -----------------------------------------------------------------------------

export interface BuildingIndex {
  building: Building;
  floor(id: FloorId): FloorDef | undefined;
  floorBase(id: FloorId): number;
  floorHeight(id: FloorId): number;
  /** floors sorted bottom to top */
  floorsUp: FloorDef[];
  /** the floor containing a height (below the lowest → lowest, above the roof → roof floor or top) */
  floorFromHeight(y: number): FloorId;
  unit(id: string): UnitDef | undefined;
  /** homes on a floor, counting duplex upper levels */
  unitsOnFloor(f: FloorId): UnitDef[];
  /** the home nearest a plan point on a floor, within tol metres */
  unitAt(f: FloorId, px: number, py: number, tol?: number): UnitDef | null;
  /** plan → scene */
  toScene(px: number, h: number, py: number): [number, number, number];
}

export function indexBuilding(b: Building): BuildingIndex {
  const byId = new Map(b.floors.map((f) => [String(f.id), f]));
  const floorsUp = [...b.floors].sort((p, q) => p.base - q.base);
  const units = new Map(b.units.map((u) => [u.id, u]));
  const onFloor = new Map<string, UnitDef[]>();
  for (const u of b.units) for (const l of u.levels) {
    const k = String(l);
    if (!onFloor.has(k)) onFloor.set(k, []);
    onFloor.get(k)!.push(u);
  }
  const { x: cx, y: cy } = b.site.center;
  const idx: BuildingIndex = {
    building: b,
    floor: (id) => byId.get(String(id)),
    floorBase: (id) => byId.get(String(id))?.base ?? 0,
    floorHeight: (id) => byId.get(String(id))?.height ?? b.floorHeight,
    floorsUp,
    floorFromHeight(y) {
      if (y < floorsUp[0].base) return floorsUp[0].id;
      const roof = floorsUp.find((f) => f.kind === 'roof');
      if (y >= b.roofY && roof) return roof.id;
      for (let i = floorsUp.length - 1; i >= 0; i--) if (y >= floorsUp[i].base) return floorsUp[i].id;
      return floorsUp[0].id;
    },
    unit: (id) => units.get(id),
    unitsOnFloor: (f) => onFloor.get(String(f)) ?? [],
    unitAt(f, px, py, tol = 1.2) {
      let best: UnitDef | null = null, bestD = Infinity;
      for (const u of idx.unitsOnFloor(f)) {
        const dx = Math.max(u.rect.x[0] - px, 0, px - u.rect.x[1]);
        const dy = Math.max(u.rect.y[0] - py, 0, py - u.rect.y[1]);
        const d = Math.hypot(dx, dy);
        if (d < bestD) { bestD = d; best = u; }
      }
      return bestD <= tol ? best : null;
    },
    toScene: (px, h, py) => [px - cx, h, py - cy],
  };
  return idx;
}

/** Default picking: kind 'basement' → its level, floor plates → their floor, else height → floor, point → home. */
export function defaultResolvePick(hit: PickHit, ix: BuildingIndex): PickResult | null {
  if (hit.kind === 'basement' && hit.userData.level != null) return { floor: hit.userData.level as FloorId };
  if (hit.kind === 'floorplate') {
    const f = hit.userData.floor as FloorId;
    return { floor: f, unit: ix.unitAt(f, hit.px, hit.py, 2.4) };
  }
  const floor = ix.floorFromHeight(hit.y + (hit.upFacing ? -0.05 : 0.02));
  const def = ix.floor(floor);
  if (def?.kind === 'residential') {
    const unit = ix.unitAt(floor, hit.px, hit.py, 2.4);
    return { floor: unit ? unit.floor : floor, rawFloor: floor, unit };
  }
  return { floor };
}

// -----------------------------------------------------------------------------
// Validation: a building is checked when a view is created, so mistakes show at once
// -----------------------------------------------------------------------------

export function validateBuilding(b: Building): string[] {
  const errs: string[] = [];
  const need = (cond: unknown, msg: string) => { if (!cond) errs.push(msg); };
  need(b && typeof b === 'object', 'building must be an object');
  if (errs.length) return errs;
  need(b.id && b.name, 'id and name are required');
  need(b.site?.center && Number.isFinite(b.site.center.x) && Number.isFinite(b.site.center.y), 'site.center {x, y} is required');
  need(b.site?.envelope?.x?.length === 2 && b.site?.envelope?.y?.length === 2, 'site.envelope {x:[a,b], y:[a,b]} is required');
  need(Array.isArray(b.floors) && b.floors.length > 0, 'floors must list at least one floor');
  need(Number.isFinite(b.roofY) && b.roofY > 0, 'roofY must be a positive height');
  need(Number.isFinite(b.floorHeight) && b.floorHeight > 0, 'floorHeight must be positive');
  need(Array.isArray(b.masses) && b.masses.length > 0, 'masses must list at least one tower footprint');
  need(b.views?.home?.pos?.length === 3 && b.views.home.target?.length === 3, 'views.home {pos, target} is required');
  need(typeof b.createModel === 'function', 'createModel(renderer) is required');
  const ids = new Set<string>();
  for (const f of b.floors ?? []) {
    const k = String(f.id);
    if (ids.has(k)) errs.push(`floor ${k} is listed twice`);
    ids.add(k);
    if (!Number.isFinite(f.base) || !(f.height > 0)) errs.push(`floor ${k}: base and a positive height are required`);
    if (!f.label || !f.group) errs.push(`floor ${k}: label and group are required`);
  }
  const sorted = [...(b.floors ?? [])].sort((p, q) => p.base - q.base);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1], c = sorted[i];
    if (a.base + a.height > c.base + 1e-6 && a.kind !== 'roof') errs.push(`floors ${a.id} and ${c.id} overlap`);
  }
  for (const m of b.masses ?? []) if (!(m.x[1] > m.x[0] && m.y[1] > m.y[0])) errs.push(`mass ${m.id}: empty footprint`);
  for (const [id, t] of Object.entries(b.unitTypes ?? {})) {
    if (t.id !== id) errs.push(`unitTypes.${id}: id mismatch (${t.id})`);
    if (!b.categories?.[t.category]) errs.push(`unit type ${id}: unknown category ${t.category}`);
  }
  const unitIds = new Set<string>();
  for (const u of b.units ?? []) {
    if (unitIds.has(u.id)) errs.push(`unit ${u.id} is listed twice`);
    unitIds.add(u.id);
    if (!b.unitTypes?.[u.typeId]) errs.push(`unit ${u.id}: unknown type ${u.typeId}`);
    if (!u.levels?.length || !u.levels.includes(u.floor)) errs.push(`unit ${u.id}: levels must include its floor`);
    for (const l of u.levels ?? []) if (!ids.has(String(l))) errs.push(`unit ${u.id}: level ${l} is not a listed floor`);
    if (!(u.rect?.x[1] > u.rect?.x[0] && u.rect?.y[1] > u.rect?.y[0])) errs.push(`unit ${u.id}: empty footprint`);
  }
  const amen = new Set((b.amenities ?? []).map((a) => a.id));
  for (const t of b.tour ?? []) if (t !== 'overview' && !amen.has(t)) errs.push(`tour stop ${t} is not an amenity`);
  if (b.defaultFloor != null && !ids.has(String(b.defaultFloor))) errs.push(`defaultFloor ${b.defaultFloor} is not a listed floor`);
  return errs;
}

export function assertBuilding(b: Building) {
  const errs = validateBuilding(b);
  if (errs.length) throw new Error(`Invalid building "${b?.id ?? '?'}":\n  - ${errs.join('\n  - ')}`);
}
