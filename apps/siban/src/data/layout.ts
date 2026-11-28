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
  center: { x: 27, y: 72 },
};

// slot: [unitNo, side, from, to, typicalType, cornerSide?]
const S = (no, side, a, b, type, corner) => ({ no, side, a, b, type, corner });

export const SLOTS = {
  E: [
    S('04', 'N', 1.3, 9.0, '2bhk-t1', 'W'), S('05', 'N', 9.0, 14.5, 'studio-3'), S('06', 'N', 14.5, 20.3, 'studio-5'),
    S('07', 'N', 20.3, 27.0, '1bhk-t4'), S('08', 'N', 27.0, 33.8, '1bhk-t4'), S('09', 'N', 33.8, 39.5, 'studio-5'),
    S('10', 'N', 39.5, 45.5, 'studio-3'), S('11', 'N', 45.5, 52.8, '2bhk-t1', 'E'),
    S('03', 'S', 1.3, 9.0, '2bhk-t1', 'W'), S('02', 'S', 13.5, 20.3, '1bhk-t3'), S('01', 'S', 20.3, 27.0, 'studio-4'),
    S('14', 'S', 27.0, 33.8, 'studio-4'), S('12/A', 'S', 33.8, 38.5, '1bhk-t3'), S('12', 'S', 45.5, 52.8, '2bhk-t1', 'E'),
  ],
  A: [
    S('12', 'N', 1.3, 9.0, '2bhk-t1', 'W'), S('12/A', 'N', 13.5, 20.3, '1bhk-t3'), S('01', 'N', 20.3, 33.8, '2bhk-t5'),
    S('02', 'N', 33.8, 38.5, '1bhk-t3'), S('03', 'N', 45.5, 52.8, '2bhk-t1', 'E'),
    S('11', 'S', 1.3, 9.0, '2bhk-t1', 'W'), S('10', 'S', 9.0, 14.5, 'studio-3'), S('09', 'S', 14.5, 20.3, 'studio-5'),
    S('08', 'S', 20.3, 27.0, '1bhk-t4'), S('07', 'S', 27.0, 33.8, '1bhk-t4'), S('06', 'S', 33.8, 39.5, 'studio-5'),
    S('05', 'S', 39.5, 45.5, 'studio-3'), S('04', 'S', 45.5, 52.8, '2bhk-t1', 'E'),
  ],
  C: [
    S('05', 'N', 0.8, 9.8, '25bhk-t1', 'W'), S('06', 'N', 9.8, 18.3, '2bhk-t4'), S('07', 'N', 18.3, 25.5, '1bhk-t2'), S('08', 'N', 25.5, 32.2, 'studio-1'),
    S('04', 'S', 0.8, 9.8, '25bhk-t1', 'W'), S('03', 'S', 9.8, 18.3, '2bhk-t4'), S('02', 'S', 18.3, 25.5, '1bhk-t2'), S('01', 'S', 25.5, 32.2, 'studio-1'),
  ],
  D: [
    S('06', 'W', 28.5, 38.5, '25bhk-t2', 'N'), S('05', 'W', 38.5, 43.0, 'studio-2'), S('04', 'W', 43.0, 51.5, '2bhk-t3'), S('03', 'W', 51.5, 60.5, '2bhk-t2'),
    S('07', 'E', 28.5, 38.0, '25bhk-t2', 'N'), S('08', 'E', 43.0, 51.5, '2bhk-t3'), S('01', 'E', 51.5, 60.5, '2bhk-t2'),
    S('02', 'E', 60.5, 67.5, '1bhk-t1'), S('09', 'E', 67.5, 72.3, 'studio-2'), S('10', 'E', 72.3, 77.5, '1bhk-t1'),
  ],
  B: [
    S('06', 'W', 81.5, 93.5, '2bhk-t2'), S('05', 'W', 93.5, 101.3, '2bhk-t3'), S('04', 'W', 101.3, 106.0, 'studio-2'), S('03', 'W', 106.0, 115.5, '25bhk-t2', 'S'),
    S('07', 'E', 77.5, 84.0, '1bhk-t1'), S('08', 'E', 84.0, 97.0, '2bhk-t3'), S('01', 'E', 97.0, 101.5, 'studio-2'), S('02', 'E', 106.5, 115.5, '25bhk-t2', 'S'),
  ],
};

// typical type → duplex penthouse type (floors 34–35), per block group
const PH_MAP = {
  AE: { 'studio-3': 'ph1-t2', 'studio-5': 'ph1-t2', 'studio-4': 'ph1-t2', '1bhk-t3': 'ph2-t1', '1bhk-t4': 'ph2-t1', '2bhk-t5': 'ph3-t1-ext' },
  C: { 'studio-1': 'ph1-t1', '1bhk-t2': 'ph3-t5', '2bhk-t4': 'ph3-t4', '25bhk-t1': 'ph4-t4' },
  BD: { 'studio-2': 'ph3-t3', '1bhk-t1': 'ph3-t3', '2bhk-t2': 'ph4-t5', '2bhk-t3': 'ph3-t2', '25bhk-t2': 'ph4-t3' },
};

function penthouseType(block, slot) {
  if (block === 'A' || block === 'E') {
    if (slot.type === '2bhk-t1') {
      // north-facing corners of E and south-facing corners of A get the 4 BHK
      const big = (block === 'E' && slot.side === 'N') || (block === 'A' && slot.side === 'S');
      return big ? (block === 'E' ? 'ph4-t1' : 'ph4-t2') : 'ph3-t1';
    }
    return PH_MAP.AE[slot.type];
  }
  if (block === 'C') return PH_MAP.C[slot.type];
  return PH_MAP.BD[slot.type];
}

function typeFor(block, slot, floor) {
  if (floor === 34) return penthouseType(block, slot);
  const ext = EXT_BALCONY_FLOORS.includes(floor);
  const base = slot.type;
  if (ext && ['1bhk-t2', '1bhk-t3', '1bhk-t4', '2bhk-t3'].includes(base)) return `${base}-ext`;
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
// both ends of the spine, and the mid-spine refuge skywalk.
export const REFUGE_EXCLUDE = new Set(['E-12', 'A-03', 'D-07', 'D-10', 'B-02']);

function slotRect(block, slot) {
  const b = BLOCKS[block];
  if (b.axis === 'x') {
    const y = slot.side === 'N' ? [b.y[0], b.corridor[0]] : [b.corridor[1], b.y[1]];
    return { x: [slot.a, slot.b], y };
  }
  const x = slot.side === 'W' ? [b.x[0], b.corridor[0]] : [b.corridor[1], b.x[1]];
  return { x, y: [slot.a, slot.b] };
}

const FACING = { N: 'North', S: 'South', E: 'East', W: 'West' };

export const UNITS: Unit[] = [];
export const UNIT_INDEX = new Map<string, Unit>();

for (const floor of RESIDENTIAL_FLOORS) {
  for (const [block, slots] of Object.entries(SLOTS)) {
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