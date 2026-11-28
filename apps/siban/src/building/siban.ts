import { type Building, type FloorDef, type PickHit, type PickResult, type BuildingIndex } from '@austial/city3d';
import { buildCampus } from '../scene/campus';
import {
  MASSES, SITE, ROOF_Y, FLOOR_H, GROUND_H, PODIUM_H, BASEMENT_H, TOP_FLOOR, REFUGE_FLOORS, SKIP_FLOOR,
  floorBase, floorLabel, floorPlanImage, floorFromHeight, UNITS,
} from '../data/layout';
import { UNIT_TYPES, CATEGORY } from '../data/unitTypes';
import { VERSES, TOUR } from '../data/verses';
import { createSibanCityModel } from './cityModel';

// =============================================================================
// Siban as a @austial/city3d building plugin. Everything the shared views show comes from here;
// the model itself is still built by scene/campus.ts (explorer) and building/cityModel.ts (map).
// =============================================================================

export const FLOOR_NOTES: Record<string, { title: string; items: string[] }> = {
  ground: { title: 'High-street retail & grand foyers', items: ['Showrooms with 20-ft wide frontages on three roads', 'Double-height AC entrance foyers for blocks A–E', 'Retail plaza and convenience store', 'Medical room, parcel & letterbox rooms, society office', 'Theatre, AV room, library & work-from-home space', 'Laundromat, salon and staff facilities'] },
  first: { title: 'The Clubverse podium', items: ['Swimming pool, splash pool & jacuzzi with deck', 'Oval party lawn with BBQ area', 'Natural terracotta cooling towers', 'Gym, pilates & Zumba studio, kick-boxing area', 'Double badminton court, game & pool rooms', 'Spa, steam & massage rooms, café, banquet hall', 'Kids’ area, mini golf, reflexology pathway, wall climbing', 'Creche, music room, art & craft room, pet plaza'] },
  'floor-2': { title: 'Residences + sky amenities', items: ['Double-height atrium & party area', 'Bar area and disco floor', 'Box cricket pitch and pickleball court', 'Sky garden and guest rooms'] },
  skip: { title: 'Skip floor', items: ['No residences on this level', 'Sky gardens bridging the blocks', 'Refuge areas as per fire norms'] },
  refuge: { title: 'Residences with refuge areas', items: ['Homes as on typical floors', 'Refuge areas & sky gardens between blocks'] },
  terrace: { title: 'Terrace amenities', items: ['Swings area & open sitting', 'Yoga deck & walking track', 'Party lawn & pantry area', 'Stargazing & O₂ sitting areas'] },
  basement: { title: 'Four levels of basement parking', items: ['About 1,800 car parks across B1–B4', 'Smart parking management, valet & mechanical parking', 'Separate entry / exit ramps', 'Water services and electrical rooms on B1'] },
};

export const EXPLORER_KEYS: [string, string][] = [
  ['Space (tap)', 'Switch between the building and its real surroundings'],
  ['Space (hold) + drag', 'Pan'],
  ['W A S D / ← ↑ → ↓', 'Move around'],
  ['Q / E', 'Rotate left / right'],
  ['R / F', 'Tilt up / down'],
  ['Z / X  or  + / −', 'Zoom in / out'],
  ['Shift', 'Move faster'],
  ['Page Up / Page Down  or  ] / [', 'Go up / down one floor'],
  ['Enter', 'Open the selected home in 3D'],
  ['Backspace', 'Close the details panel'],
  ['1 – 6, 0', 'Default · North · East · South · West · Top · Surroundings'],
  ['T · N · B · K', 'Amenity tour · Day / dusk · Basements B1–B4 · Lift cores'],
  ['L · C', 'Amenity hotspots · Neighbourhood labels'],
  ['H or ?', 'Show / hide this guide'],
  ['Esc', 'Release the keyboard'],
];

function floorNotes(f: number | string): FloorDef['notes'] {
  if (typeof f === 'number' && f >= 2 && f !== SKIP_FLOOR) {
    return REFUGE_FLOORS.includes(f) ? FLOOR_NOTES.refuge : f === 2 ? FLOOR_NOTES['floor-2'] : undefined;
  }
  const kind = typeof f === 'string' && f.startsWith('B') ? 'basement' : f === 'T' ? 'terrace' : f === 'G' ? 'ground' : f === 1 ? 'first' : 'skip';
  return FLOOR_NOTES[kind] || FLOOR_NOTES.skip;
}

const floor = (id: number | string, group: string, kind: FloorDef['kind'], height: number, extra: Partial<FloorDef> = {}): FloorDef => ({
  id, group, kind, height, base: id === 'T' ? ROOF_Y : floorBase(id), label: floorLabel(id), plan: floorPlanImage(id), notes: floorNotes(id), ...extra,
});

const FLOORS: FloorDef[] = [
  floor('T', 'Terrace', 'roof', 2.8),
  floor(35, 'Penthouses', 'residential', FLOOR_H),
  floor(34, 'Penthouses', 'residential', FLOOR_H),
  ...Array.from({ length: 32 }, (_, i) => 33 - i).map((f) => floor(f, 'Residences', 'residential', FLOOR_H, f === SKIP_FLOOR ? { muted: true } : {})),
  floor(1, 'Podium', 'podium', PODIUM_H, { focusY: 5 }),
  floor('G', 'Podium', 'podium', GROUND_H, { focusY: 5 }),
  ...[1, 2, 3, 4].map((n) => floor(`B${n}`, 'Basements', 'basement', BASEMENT_H, { focusY: -6 })),
];

/** Siban's original picking rules (podium deck band, duplex top floor counts as floor 34). */
function resolvePick(h: PickHit, ix: BuildingIndex): PickResult | null {
  if (h.kind === 'basement') return { floor: h.userData.level as string };
  if (h.kind === 'floorplate') {
    const f = h.userData.floor as number;
    return { floor: f, unit: ix.unitAt(f, h.px, h.py, 2.4) };
  }
  let f: number | string = floorFromHeight(h.y + (h.upFacing ? -0.05 : 0.02));
  if (h.kind === 'tower' && h.upFacing && h.y >= ROOF_Y - 0.1) return { floor: 'T' };
  if (h.kind === 'podium') {
    if (h.upFacing) f = h.y > GROUND_H + 1 ? 1 : 'G';
    return { floor: f };
  }
  if (typeof f === 'number' && f >= 2) {
    const unit = ix.unitAt(f, h.px, h.py, 2.4);
    return { floor: f === TOP_FLOOR ? 34 : f, rawFloor: f, unit };
  }
  return { floor: f };
}

export const SIBAN: Building = {
  id: 'siban',
  name: 'Siban',
  site: { center: SITE.center, envelope: { x: [SITE.envelope.x[0], SITE.envelope.x[1]], y: [SITE.envelope.y[0], SITE.envelope.y[1]] } },
  floors: FLOORS,
  roofY: ROOF_Y,
  floorHeight: FLOOR_H,
  masses: MASSES.map((m) => ({ id: m.id, x: [m.x[0], m.x[1]], y: [m.y[0], m.y[1]] })),
  podium: { rect: { x: [1.3, 52.8], y: [1.8, 142.3] }, top: GROUND_H + PODIUM_H },
  blockLabels: [{ id: 'E', x: 27, y: 10.7 }, { id: 'A', x: 27, y: 133.3 }, { id: 'C', x: 12, y: 72 }, { id: 'D', x: 43, y: 44 }, { id: 'B', x: 43, y: 100 }],
  categories: CATEGORY,
  unitTypes: UNIT_TYPES,
  units: UNITS,
  amenities: VERSES,
  tour: TOUR,
  views: {
    home: { pos: [-230, 150, 250], target: [0, 48, 0] },
    north: { pos: [0, 110, -330], target: [0, 55, 0] },
    east: { pos: [330, 110, 0], target: [0, 55, 0] },
    south: { pos: [0, 110, 330], target: [0, 55, 0] },
    west: { pos: [-330, 110, 0], target: [0, 55, 0] },
    top: { pos: [0, 430, 0.01], target: [0, 0, 0] },
    // the real neighbourhood: Shram Marg, Sobha, the East Gate, the CBD skyline beyond
    context: { pos: [560, 430, 820], target: [-260, 20, -40] },
  },
  viewKeys: ['home', 'north', 'east', 'south', 'west', 'top', 'context'],
  structureViews: {
    basements: { pos: [-105, 16, 118], target: [0, -8, 8] },
    lifts: { pos: [-210, 150, 235], target: [0, 45, 0] },
  },
  features: { basements: true, lifts: true, dollhouse: true, tour: true },
  defaultFloor: 12,
  cityDataUrl: '/data/giftcity.json',
  planBase: '/data/plans/',
  createModel: (renderer) => buildCampus(renderer),
  createCityModel: (ctx) => createSibanCityModel(ctx),
  city: {
    labelHtml: '<img src="/img/logo-sign-white.png" alt="siban" /><span>Plot 46 K &amp; L · DTA</span>',
    kind: 'Mixed-use · 5 blocks · G+35',
    view: { target: [0, 45, 0], offset: [-230, 170, 300] },
  },
  resolvePick,
  ui: {
    intro: { eyebrow: 'DTA-GIFT City · Gandhinagar', title: 'The Multiverse', titleEm: 'of Lifestyle', lede: 'Five connected blocks, G+35 storeys, studios to duplex penthouses. Turn the model, then click any home, floor or amenity.' },
    keys: EXPLORER_KEYS,
    logo: '/img/logo-w.png',
    address: 'Plot 46 K & L, DTA-GIFT City · Shram Marg, near the East Gate',
  },
};
