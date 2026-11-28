// @ts-nocheck — ported from plain JS and typed loosely; its exports are typed at the package boundary. See README (known debt).
// Building layout traced from the brochure floor plans (typical floor 4,6,10…).
// Plan coordinates in metres: x = east, y = south (north is up on the plans),
// origin at the north-west corner of the building envelope.
// NOTE: unit footprints and type-per-position are traced/inferred from the key
// plans in the brochure and are indicative — verify against the master unit sheet.

import { UNIT_TYPES } from './unitTypes';
import type { Unit } from './types';

// ---------- vertical levels ----------
export const GROUND_H = 5.4; // retail, double height
export const PODIUM_H = 4.8; // first floor clubverse
export const FLOOR_H = 3.15;
export const TOP_FLOOR = 35;
export const BASEMENT_H = 3.3;

export function floorBase(f) {
  if (f === 'G' || f === 0) return 0;
  if (f === 1) return GROUND_H;
  if (typeof f === 'string' && f.startsWith('B')) return -BASEMENT_H * Number(f.slice(1));
  return GROUND_H + PODIUM_H + (f - 2) * FLOOR_H;
}
export function floorHeight(f) {
  if (f === 'G' || f === 0) return GROUND_H;
  if (f === 1) return PODIUM_H;
  if (typeof f === 'string' && f.startsWith('B')) return BASEMENT_H;
  return FLOOR_H;
}
export const ROOF_Y = floorBase(TOP_FLOOR) + FLOOR_H; // ≈117.3 m

export const REFUGE_FLOORS = [8, 13, 18, 28, 33];
export const SKIP_FLOOR = 23;
export const EXT_BALCONY_FLOORS = [3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 25, 27, 32];

export function floorKind(f) {
  if (f === 'G') return 'ground';
  if (f === 1) return 'first';
  if (f === 2) return 'floor-2';
  if (f === SKIP_FLOOR) return 'skip';
  if (f === 34 || f === 35) return 'penthouse';
  if (REFUGE_FLOORS.includes(f)) return 'refuge';
  return 'typical';
}

export function floorPlanImage(f) {
  if (f === 'G') return '/img/plans/ground.webp';
  if (f === 1) return '/img/plans/first.webp';
  if (f === 2) return '/img/plans/floor-2.webp';
  if (f === 13) return '/img/plans/floor-13.webp';
  if (f === 23) return '/img/plans/skip-23.webp';
  if (f === 32) return '/img/plans/floor-32.webp';
  if (f === 34) return '/img/plans/ph-34.webp';
  if (f === 35) return '/img/plans/ph-35.webp';
  if (f === 'T') return '/img/plans/terrace.webp';
  if (f === 'B1') return '/img/plans/basement-1.webp';
  if (typeof f === 'string' && f.startsWith('B')) return '/img/plans/basement-2-4.webp';
  if (REFUGE_FLOORS.includes(f)) return '/img/plans/refuge.webp';
  if (EXT_BALCONY_FLOORS.includes(f)) return '/img/plans/odd-ext.webp';
  return '/img/plans/typical.webp';
}

export function floorLabel(f) {
  if (f === 'G') return 'Ground · High-street retail';
  if (f === 1) return 'Level 1 · Clubverse podium';
  if (f === 'T') return 'Terrace';
  if (typeof f === 'string' && f.startsWith('B')) return `Basement ${f.slice(1)} · Parking`;
  if (f === 34 || f === 35) return `Floor ${f} · Duplex penthouses`;
  if (f === SKIP_FLOOR) return `Floor ${f} · Skip floor`;
  if (REFUGE_FLOORS.includes(f)) return `Floor ${f} · Residences + refuge`;
  return `Floor ${f} · Residences`;
}

// ---------- blocks ----------
// axis 'x' = corridor runs east–west (sides N/S); axis 'y' = corridor runs north–south (sides W/E)
export const BLOCKS = {
  E: { id: 'E', x: [1.3, 52.8], y: [1.8, 19.6], axis: 'x', corridor: [9.6, 11.5] },
  A: { id: 'A', x: [1.3, 52.8], y: [124.3, 142.3], axis: 'x', corridor: [132.5, 134.5] },
  C: { id: 'C', x: [0.8, 34.0], y: [63.0, 81.0], axis: 'x', corridor: [71.2, 73.0] },
  D: { id: 'D', x: [34.0, 52.5], y: [28.5, 77.5], axis: 'y', corridor: [42.3, 44.2] },
  B: { id: 'B', x: [34.0, 52.5], y: [77.5, 115.5], axis: 'y', corridor: [42.3, 44.2] },
};

// Tower masses used for 3D (D+B are one continuous spine).
export const MASSES = [
  { id: 'E', x: [1.3, 52.8], y: [1.8, 19.6] },
  { id: 'A', x: [1.3, 52.8], y: [124.3, 142.3] },
  { id: 'C', x: [0.8, 34.0], y: [63.0, 81.0] },
  { id: 'BD', x: [34.0, 52.5], y: [28.5, 115.5] },
];

export const SITE = {
  envelope: { x: [0, 54.5], y: [0, 144] },
  // The plan point that sits at the plot centre (scene origin). The envelope's own centre is
  // (27, 72); the OSM plot (85.6 × 131.4 m) is shorter than the 144 m envelope, so centred on it
  // Block A overhung Shram Marg by 2.3 m. y = 78 slides the building 6 m north along its axis
  // (3.7 m clear of the road edge, no other building touched). The 6 m is a chosen setback, not
  // a surveyed value: the brochure gives no site plan with road offsets.
  center: { x: 27, y: 78 },
};

// slot: [unitNo, side, from, to, typicalType, cornerSide?, opts?]
// opts.geom: the block whose corridor geometry the home sits on (C-09 / C-10 sit on the spine)
// opts.entry: the way the entrance faces when it is not the corridor side (corner homes open
//   off the end of the corridor); opts.span: the home's extent across the block (plan metres)
// opts.mirror: the home is the brochure drawing mirrored (its partner across the block's centre
//   line or the corridor is drawn as is) — see the README "Home types and positions"
// Types from the key plans on each type sheet; positions from the party walls of the
// "4,6,10,12,…" typical floor plan (Block E/A walls at 8.6, 13.3, 20.2, 27.1, 33.9, 40.8, 45.5;
// spine walls at 37.5, 42.2, 51.3, 60.4, 67.3, 72.0, 76.6, 83.6, 92.7, 101.8, 106.4).
const S = (no, side, a, b, type, corner, opts = {}) => ({ no, side, a, b, type, corner, ...opts });
const M = { mirror: true };

export const SLOTS = {
  // E: the sheets drawn as is face the corridor; a mirrored home is its neighbour's reflection
  E: [
    S('04', 'N', 1.3, 8.6, '2bhk-t1', 'W', { entry: 'e', span: [1.8, 10.55] }), S('05', 'N', 8.6, 13.3, 'studio-3'), S('06', 'N', 13.3, 20.2, '1bhk-t4'),
    S('07', 'N', 20.2, 27.1, '1bhk-t4', undefined, M), S('08', 'N', 27.1, 33.9, '1bhk-t4'), S('09', 'N', 33.9, 40.8, '1bhk-t4', undefined, M),
    S('10', 'N', 40.8, 45.5, 'studio-3', undefined, M), S('11', 'N', 45.5, 52.8, '2bhk-t1', 'E', { entry: 'w', span: [1.8, 10.55], ...M }),
    S('03', 'S', 1.3, 8.6, '2bhk-t1', 'W', { entry: 'e', span: [10.55, 19.6], ...M }), S('02', 'S', 13.3, 20.2, '1bhk-t3'), S('01', 'S', 20.2, 27.1, 'studio-4'),
    S('14', 'S', 27.1, 33.9, 'studio-4', undefined, M), S('12/A', 'S', 33.9, 38.6, 'studio-5', undefined, M), S('12', 'S', 45.5, 52.8, '2bhk-t1', 'E', { entry: 'w', span: [10.55, 19.6] }),
  ],
  // A: Block E reflected north–south, so each home has the opposite flag to its E counterpart
  A: [
    S('12', 'N', 1.3, 8.6, '2bhk-t1', 'W', { entry: 'e', span: [124.3, 133.5] }), S('12/A', 'N', 13.3, 20.2, '1bhk-t3', undefined, M), S('01', 'N', 20.2, 33.9, '2bhk-t5'),
    S('02', 'N', 33.9, 38.6, 'studio-5'), S('03', 'N', 45.5, 52.8, '2bhk-t1', 'E', { entry: 'w', span: [124.3, 133.5], ...M }),
    S('11', 'S', 1.3, 8.6, '2bhk-t1', 'W', { entry: 'e', span: [133.5, 142.3], ...M }), S('10', 'S', 8.6, 13.3, 'studio-3', undefined, M), S('09', 'S', 13.3, 20.2, '1bhk-t4', undefined, M),
    S('08', 'S', 20.2, 27.1, '1bhk-t4'), S('07', 'S', 27.1, 33.9, '1bhk-t4', undefined, M), S('06', 'S', 33.9, 40.8, '1bhk-t4'),
    S('05', 'S', 40.8, 45.5, 'studio-3'), S('04', 'S', 45.5, 52.8, '2bhk-t1', 'E', { entry: 'w', span: [133.5, 142.3] }),
  ],
  // C: the 2.5BHK corners open east off the corridor's end; C-04 is the sheet as drawn, C-05 its
  // north–south reflection (half the block depth each)
  C: [
    S('05', 'N', 0.8, 9.8, '25bhk-t1', 'W', { entry: 'e', span: [63.0, 72.1], ...M }), S('06', 'N', 9.8, 18.4, '2bhk-t4'), S('07', 'N', 18.4, 25.3, '1bhk-t2'), S('08', 'N', 25.3, 32.0, '1bhk-t2', undefined, M),
    S('04', 'S', 0.8, 9.8, '25bhk-t1', 'W', { entry: 'e', span: [72.1, 81.0] }), S('03', 'S', 9.8, 18.4, '2bhk-t4', undefined, M), S('02', 'S', 18.4, 25.3, '1bhk-t2', undefined, M), S('01', 'S', 25.3, 32.0, '1bhk-t2'),
    // the two studios on the spine's east side at C's level (studio type 1 sheet: "Block C")
    S('09', 'E', 67.3, 72.0, 'studio-1', undefined, { geom: 'D' }), S('10', 'E', 72.0, 76.6, 'studio-1', undefined, { geom: 'D', ...M }),
  ],
  // D / B: the 2.5BHK corners are the sheet turned to face the corridor (D-06 as drawn); D-07 is
  // its east–west reflection and B-03 / B-02 the north–south reflections of the D pair
  D: [
    S('06', 'W', 28.5, 37.5, '25bhk-t2', 'N'), S('05', 'W', 37.5, 42.2, 'studio-2'), S('04', 'W', 42.2, 51.3, '2bhk-t3', undefined, M), S('03', 'W', 51.3, 60.4, '2bhk-t3'),
    S('07', 'E', 28.5, 37.5, '25bhk-t2', 'N', M), S('08', 'E', 42.2, 51.3, '2bhk-t2'), S('01', 'E', 51.3, 60.4, '2bhk-t2', undefined, M),
    S('02', 'E', 60.4, 67.3, '1bhk-t1', undefined, M),
  ],
  B: [
    S('06', 'W', 83.6, 92.7, '2bhk-t3', undefined, M), S('05', 'W', 92.7, 101.8, '2bhk-t3'), S('04', 'W', 101.8, 106.5, 'studio-2', undefined, M), S('03', 'W', 106.5, 115.5, '25bhk-t2', 'S', M),
    S('07', 'E', 76.6, 83.6, '1bhk-t1'), S('08', 'E', 83.6, 92.7, '2bhk-t2'), S('01', 'E', 92.7, 101.8, '2bhk-t2', undefined, M), S('02', 'E', 106.5, 115.5, '25bhk-t2', 'S'),
  ],
};

// Penthouses (floors 34-35, duplex): their own plan, "34 penthouse floor plan lower level" — 34
// homes, numbered 3401-3408 per block. Types and positions from the key plan on each penthouse
// type sheet (public/img/units/ph*.webp); mirrors follow the typical home each duplex sits above
// (its lower level continues that home) and the blocks' symmetry; extents from the typical walls (corners 1.3-13.3 and
// 40.8-52.8 in E and A, 4BHK middles 13.3-27.1 and 27.1-40.8).
const PH_SLOTS = {
  E: [
    S('03', 'N', 1.3, 13.3, 'ph4-t1', 'W', { entry: 'e', span: [1.8, 10.55] }), S('04', 'N', 13.3, 27.1, 'ph4-t2'), S('05', 'N', 27.1, 40.8, 'ph4-t2', undefined, M),
    S('06', 'N', 40.8, 52.8, 'ph4-t1', 'E', { entry: 'w', span: [1.8, 10.55], ...M }),
    S('02', 'S', 1.3, 8.6, 'ph3-t1-ext', 'W', { entry: 'e', span: [10.55, 19.6], ...M }), S('01', 'S', 13.3, 20.2, 'ph2-t1'), S('08', 'S', 33.9, 38.6, 'ph1-t2', undefined, M),
    S('07', 'S', 45.5, 52.8, 'ph3-t1', 'E', { entry: 'w', span: [10.55, 19.6] }),
  ],
  A: [
    S('07', 'N', 1.3, 8.6, 'ph3-t1-ext', 'W', { entry: 'e', span: [124.3, 133.5] }), S('12/A', 'N', 13.3, 20.2, 'ph2-t1', undefined, M), S('01', 'N', 33.9, 38.6, 'ph1-t2'),
    S('02', 'N', 45.5, 52.8, 'ph3-t1', 'E', { entry: 'w', span: [124.3, 133.5], ...M }),
    S('06', 'S', 1.3, 13.3, 'ph4-t1', 'W', { entry: 'e', span: [133.5, 142.3], ...M }), S('05', 'S', 13.3, 27.1, 'ph4-t2', undefined, M), S('04', 'S', 27.1, 40.8, 'ph4-t2'),
    S('03', 'S', 40.8, 52.8, 'ph4-t1', 'E', { entry: 'w', span: [133.5, 142.3] }),
  ],
  C: [
    S('04', 'N', 0.8, 9.8, 'ph3-t4', 'W', { entry: 'e', span: [63.0, 72.1], ...M }), S('05', 'N', 9.8, 18.8, 'ph3-t5'), S('06', 'N', 18.8, 32.0, 'ph4-t4'),
    S('03', 'S', 0.8, 9.8, 'ph3-t4', 'W', { entry: 'e', span: [72.1, 81.0] }), S('02', 'S', 9.8, 18.8, 'ph3-t5', undefined, M), S('01', 'S', 18.8, 32.0, 'ph4-t4', undefined, M),
    S('07', 'E', 67.3, 72.0, 'ph1-t1', undefined, { geom: 'D' }), S('08', 'E', 72.0, 76.6, 'ph1-t1', undefined, { geom: 'D', ...M }),
  ],
  D: [
    S('04', 'W', 28.5, 42.2, 'ph4-t3', 'N'), S('03', 'W', 42.2, 51.3, 'ph3-t2', undefined, M), S('02', 'W', 51.3, 60.4, 'ph3-t2'),
    S('05', 'E', 28.5, 37.5, 'ph4-t5', 'N', M), S('01', 'E', 60.4, 67.3, 'ph3-t3', undefined, M),
  ],
  B: [
    S('04', 'W', 83.6, 92.7, 'ph3-t2', undefined, M), S('03', 'W', 92.7, 101.8, 'ph3-t2'), S('02', 'W', 101.8, 115.5, 'ph4-t3', 'S', M),
    S('05', 'E', 76.6, 83.6, 'ph3-t3'), S('01', 'E', 106.5, 115.5, 'ph4-t5', 'S'),
  ],
};

function typeFor(block, slot, floor) {
  if (floor === 34) return slot.type;
  const ext = EXT_BALCONY_FLOORS.includes(floor);
  const base = slot.type;
  if (ext && ['1bhk-t2', '1bhk-t3', '1bhk-t4', '2bhk-t3'].includes(base)) return `${base}-ext`;
  if (floor === 2 && block === 'E' && base === 'studio-4') return 'studio-4-nb'; // Studio 4_1, no balcony (E-201, E-214)
  if (floor === 32 && base === '2bhk-t1') return '2bhk-t1-ext';
  if (floor === 33 && base === '25bhk-t2') return '25bhk-t2-ext';
  return base;
}

export function unitNumber(floor, no) {
  return `${floor}${no}`;
}

export const RESIDENTIAL_FLOORS = [];
for (let f = 2; f <= 34; f++) if (f !== SKIP_FLOOR) RESIDENTIAL_FLOORS.push(f);

// Floor 2: the western half of block C is the double-height atrium / party area.
const FLOOR2_EXCLUDE = new Set(['C-03', 'C-04', 'C-05', 'C-06']);
// Refuge floors (brochure "8,18,28,33 Refuge floor plan" and floor 13): refuge
// areas take the place of these homes — E and A east-end refuges, the refuges at
// both ends of the spine, and the mid-spine refuge skywalk (in place of C-10).
export const REFUGE_EXCLUDE = new Set(['E-12', 'A-03', 'D-07', 'C-10', 'B-02']);

function slotRect(block, slot) {
  const b = BLOCKS[slot.geom ?? block];
  if (b.axis === 'x') {
    const y = slot.span ?? (slot.side === 'N' ? [b.y[0], b.corridor[0]] : [b.corridor[1], b.y[1]]);
    return { x: [slot.a, slot.b], y };
  }
  const x = slot.span ?? (slot.side === 'W' ? [b.x[0], b.corridor[0]] : [b.corridor[1], b.x[1]]);
  return { x, y: [slot.a, slot.b] };
}

const FACING = { N: 'North', S: 'South', E: 'East', W: 'West' };

export const UNITS: Unit[] = [];
export const UNIT_INDEX = new Map<string, Unit>();

for (const floor of RESIDENTIAL_FLOORS) {
  for (const [block, slots] of Object.entries(floor === 34 ? PH_SLOTS : SLOTS)) {
    for (const slot of slots) {
      if (floor === 2 && FLOOR2_EXCLUDE.has(`${block}-${slot.no}`)) continue;
      if (REFUGE_FLOORS.includes(floor) && REFUGE_EXCLUDE.has(`${block}-${slot.no}`)) continue;
      const typeId = typeFor(block, slot, floor);
      const type = UNIT_TYPES[typeId];
      if (!type) continue;
      const id = `${block}-${unitNumber(floor, slot.no)}`;
      const facing = [FACING[slot.side]];
      if (slot.corner) facing.push(FACING[slot.corner]);
      const u = {
        id,
        block,
        floor,
        levels: floor === 34 ? [34, 35] : [floor],
        no: slot.no,
        side: slot.side,
        corner: slot.corner,
        rect: slotRect(block, slot),
        typeId,
        category: type.category,
        facing: facing.join(' + '),
        status: 'available', // replace with live inventory when supplied
        // the brochure drawing mirrored
        mirror: !!slot.mirror,
        entry: slot.entry,
      };
      UNITS.push(u);
      UNIT_INDEX.set(id, u);
    }
  }
}

export function unitsOnFloor(floor) {
  const f = floor === 35 ? 34 : floor;
  return UNITS.filter((u) => u.floor === f);
}

// Find the unit at a plan-space point on a given floor (used for 3D picking).
export function unitAt(floor, px, py, tol = 1.2) {
  const list = unitsOnFloor(floor);
  let best = null;
  let bestD = Infinity;
  for (const u of list) {
    const dx = Math.max(u.rect.x[0] - px, 0, px - u.rect.x[1]);
    const dy = Math.max(u.rect.y[0] - py, 0, py - u.rect.y[1]);
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = u; }
  }
  return bestD <= tol ? best : null;
}

export const ALL_FLOORS = ['T', 35, 34, ...Array.from({ length: 32 }, (_, i) => 33 - i), 1, 'G', 'B1', 'B2', 'B3', 'B4'];

export function floorFromHeight(y) {
  if (y < 0) return `B${Math.min(4, Math.ceil(-y / BASEMENT_H))}`;
  if (y < GROUND_H) return 'G';
  if (y < GROUND_H + PODIUM_H) return 1;
  const f = 2 + Math.floor((y - GROUND_H - PODIUM_H) / FLOOR_H);
  return f > TOP_FLOOR ? 'T' : f;
}