// Unit types transcribed from the Siban Apartment & Penthouse brochures.
// Areas are in sq.m. as printed (BUP = built-up, RERA = RERA carpet).
// rooms: [name, metric size]

import type { Category, CategoryInfo, UnitType } from './types';

export const CATEGORY: Record<Category, CategoryInfo> = {
  studio: { label: 'Studio', color: '#8cc2b6' },
  '1bhk': { label: '1 BHK', color: '#7fa6d6' },
  '2bhk': { label: '2 BHK', color: '#a99bd8' },
  '25bhk': { label: '2.5 BHK', color: '#d8b27c' },
  ph: { label: 'Penthouse', color: '#d9846c' },
};

const t = (
  id: string,
  category: Category,
  name: string,
  blocks: string,
  bup: number,
  rera: number,
  rooms: [string, string][],
): UnitType => ({ id, category, name, blocks, bup, rera, rooms, plan: `/img/units/${id}.webp` });

export const UNIT_TYPES: Record<string, UnitType> = Object.fromEntries([
  t('studio-1', 'studio', 'Studio Apartment · Type 1', 'C', 33.72, 29.93, [['Studio', '2.91 × 4.65 m'], ['Balcony', '2.91 × 1.05 m'], ['Kitchen / Dining', '4.20 × 2.17 m'], ['Toilet', '1.20 × 2.35 m'], ['Utility', '1.20 × 1.00 m']]),
  t('studio-2', 'studio', 'Studio Apartment · Type 2', 'B & D', 34.16, 30.98, [['Studio', '2.90 × 4.05 m'], ['Balcony', '2.90 × 1.05 m'], ['Kitchen / Dining', '4.20 × 2.77 m'], ['Toilet', '1.20 × 2.40 m'], ['Utility', '1.20 × 1.00 m']]),
  t('studio-3', 'studio', 'Studio Apartment · Type 3', 'A & E', 31.82, 28.46, [['Studio', '2.90 × 4.05 m'], ['Balcony', '2.90 × 1.05 m'], ['Kitchen / Dining', '4.20 × 2.17 m'], ['Toilet', '1.20 × 2.35 m'], ['Utility', '1.20 × 1.05 m']]),
  t('studio-4', 'studio', 'Studio Apartment · Type 4', 'E', 34.52, 29.81, [['Studio', '3.18 × 3.97 m'], ['Balcony', '1.69 × 1.00 m'], ['Kitchen / Dining', '3.12 × 2.65 m'], ['Walk-in wardrobe', '1.60 × 3.10 m'], ['Toilet', '2.12 × 1.22 m']]),
  // Studio 4_1 (E-201, E-214 — the sheet's note reads "A-201, 214" but this type exists only in Block E): the same
  // plan without the balcony; BUP is the printed 34.52 less the 1.69 m² balcony, carpet is unchanged; neither brochure PDF has the area sheet the studio sheet refers to
  { ...t('studio-4-nb', 'studio', 'Studio Apartment · Type 4 · Without balcony · built-up area approx.', 'E', 32.83, 29.81, [['Studio', '3.18 × 3.97 m'], ['Kitchen / Dining', '3.12 × 2.65 m'], ['Walk-in wardrobe', '1.60 × 3.10 m'], ['Toilet', '2.12 × 1.22 m']]), plan: '/img/units/studio-4.webp' },
  t('studio-5', 'studio', 'Studio Apartment · Type 5', 'A & E', 32.17, 27.78, [['Studio', '2.90 × 3.85 m'], ['Balcony', '2.90 × 1.05 m'], ['Kitchen / Dining', '4.20 × 2.17 m'], ['Toilet', '1.20 × 2.35 m'], ['Utility', '1.20 × 0.82 m']]),

  t('1bhk-t1', '1bhk', '1 BHK · Type 1', 'B & D', 47.5, 42.99, [['Living / Dining', '3.05 × 4.30 m'], ['Balcony', '3.05 × 1.05 m'], ['Kitchen', '4.15 × 2.32 m'], ['Toilet', '2.11 × 1.38 m'], ['Bedroom', '3.21 × 3.42 m']]),
  t('1bhk-t2', '1bhk', '1 BHK · Type 2', 'C', 46.68, 41.32, [['Living / Dining', '3.10 × 4.30 m'], ['Balcony', '3.10 × 1.05 m'], ['Kitchen', '4.15 × 2.08 m'], ['Toilet', '2.05 × 1.38 m'], ['Bedroom', '3.10 × 3.47 m']]),
  t('1bhk-t2-ext', '1bhk', '1 BHK · Type 2 · Extended balcony', 'C', 52.42, 48.72, [['Living / Dining', '3.10 × 4.30 m'], ['Balcony', '3.10 × 1.05 m'], ['Kitchen', '4.15 × 2.08 m'], ['Toilet', '2.05 × 1.38 m'], ['Bedroom', '3.10 × 3.47 m'], ['Extended balcony', '6.90 × 1.00 m']]),
  t('1bhk-t3', '1bhk', '1 BHK · Type 3', 'A & E', 45.67, 40.29, [['Living / Dining', '3.00 × 4.22 m'], ['Balcony', '3.00 × 1.05 m'], ['Kitchen', '4.62 × 1.80 m'], ['Toilet', '2.20 × 1.30 m'], ['Bedroom', '3.20 × 3.02 m']]),
  t('1bhk-t3-ext', '1bhk', '1 BHK · Type 3 · Extended balcony', 'A & E', 52.57, 46.95, [['Living / Dining', '3.00 × 4.22 m'], ['Balcony', '3.00 × 1.05 m'], ['Kitchen', '4.62 × 1.80 m'], ['Toilet', '2.20 × 1.30 m'], ['Bedroom', '3.20 × 3.02 m'], ['Extended balcony', '6.90 × 1.00 m']]),
  t('1bhk-t4', '1bhk', '1 BHK · Type 4', 'A & E', 44.11, 39.86, [['Living / Dining', '3.05 × 4.22 m'], ['Balcony', '3.05 × 1.05 m'], ['Kitchen', '4.15 × 1.80 m'], ['Toilet', '2.05 × 1.37 m'], ['Bedroom', '3.15 × 3.33 m']]),
  t('1bhk-t4-ext', '1bhk', '1 BHK · Type 4 · Extended balcony', 'A & E', 50.32, 46.09, [['Living / Dining', '3.05 × 4.22 m'], ['Balcony', '3.05 × 1.05 m'], ['Kitchen', '4.15 × 1.80 m'], ['Toilet', '2.05 × 1.37 m'], ['Bedroom', '3.15 × 3.33 m'], ['Extended balcony', '6.45 × 1.00 m']]),

  t('2bhk-t1', '2bhk', '2 BHK · Type 1', 'A & E', 59.92, 53.34, [['Living / Dining / Kitchen', '3.00 × 5.85 m'], ['Balcony', '3.00 × 1.05 m'], ['Utility', '1.65 × 1.37 m'], ['Toilet', '2.35 × 1.20 m'], ['Bedroom', '3.55 × 2.74 m'], ['Master bedroom', '3.55 × 2.78 m'], ['Toilet', '2.35 × 1.25 m']]),
  t('2bhk-t1-ext', '2bhk', '2 BHK · Type 1 · Extended balcony', 'A & E', 65.48, 58.82, [['Living / Dining / Kitchen', '3.00 × 5.85 m'], ['Balcony', '3.00 × 1.00 m'], ['Utility', '3.00 × 2.33 m'], ['Toilet', '2.35 × 1.20 m'], ['Bedroom', '3.55 × 2.74 m'], ['Master bedroom', '3.55 × 2.78 m'], ['Toilet', '2.35 × 1.25 m'], ['Extended balcony', '5.68 × 1.00 m']]),
  t('2bhk-t2', '2bhk', '2 BHK · Type 2', 'B & D', 55.95, 49.66, [['Living room', '3.05 × 2.72 m'], ['Balcony', '3.05 × 1.05 m'], ['Kitchen / Dining', '3.05 × 3.90 m'], ['Toilet', '2.08 × 1.35 m'], ['Lounge', '2.41 × 2.60 m'], ['Master bedroom', '2.82 × 3.50 m'], ['Toilet', '2.14 × 1.35 m']]),
  t('2bhk-t3', '2bhk', '2 BHK · Type 3', 'B & D', 69.81, 63.71, [['Living / Dining', '3.00 × 6.68 m'], ['Balcony', '2.90 × 1.05 m'], ['Kitchen', '2.72 × 2.00 m'], ['Utility', '1.45 × 1.26 m'], ['Lounge', '2.42 × 3.20 m'], ['Toilet', '1.35 × 2.17 m'], ['Study area', '2.52 × 2.42 m'], ['Bedroom', '2.75 × 4.10 m'], ['Toilet', '1.30 × 2.17 m']]),
  t('2bhk-t3-ext', '2bhk', '2 BHK · Type 3 · Extended balcony', 'B & D', 75.83, 69.51, [['Living / Dining', '3.00 × 6.68 m'], ['Balcony', '2.90 × 1.05 m'], ['Kitchen', '2.72 × 2.00 m'], ['Utility', '1.45 × 1.26 m'], ['Lounge', '2.42 × 3.20 m'], ['Toilet', '1.35 × 2.17 m'], ['Study area', '2.52 × 2.42 m'], ['Bedroom', '2.75 × 4.10 m'], ['Toilet', '1.30 × 2.17 m'], ['Extended balcony', '6.02 × 1.00 m']]),
  t('2bhk-t4', '2bhk', '2 BHK · Type 4', 'C', 65.83, 60.76, [['Living / Dining', '3.00 × 6.38 m'], ['Balcony', '2.90 × 1.05 m'], ['Kitchen', '2.52 × 1.91 m'], ['Utility', '1.49 × 1.26 m'], ['Lounge', '2.59 × 3.05 m'], ['Toilet', '1.39 × 2.02 m'], ['Study area', '2.59 × 2.37 m'], ['Bedroom', '2.93 × 3.95 m'], ['Toilet', '1.44 × 2.02 m']]),
  t('2bhk-t5', '2bhk', '2 BHK · Type 5', 'A', 68.69, 60.24, [['Living / Dining', '3.05 × 6.05 m'], ['Balcony', '1.91 × 1.22 m'], ['Kitchen', '1.80 × 3.97 m'], ['Toilet', '1.68 × 1.67 m'], ['Common toilet', '1.24 × 2.27 m'], ['Bedroom', '2.72 × 3.97 m'], ['Master bedroom', '3.05 × 3.97 m']]),

  t('25bhk-t1', '25bhk', '2.5 BHK · Type 1', 'C', 71.35, 65.77, [['Living / Dining', '4.06 × 2.98 m'], ['Balcony', '1.10 × 2.88 m'], ['Kitchen', '2.24 × 3.91 m'], ['Lounge', '3.61 × 2.30 m'], ['Toilet', '2.24 × 1.27 m'], ['Bedroom', '3.24 × 2.94 m'], ['Master bedroom', '3.51 × 2.94 m'], ['Toilet', '1.45 × 1.94 m']]),
  t('25bhk-t2', '25bhk', '2.5 BHK · Type 2', 'B & D', 74.45, 67.48, [['Living room', '3.00 × 3.97 m'], ['Balcony', '3.00 × 1.05 m'], ['Kitchen / Dining', '2.64 × 2.68 m'], ['Lounge', '2.10 × 3.47 m'], ['Toilet', '1.25 × 2.50 m'], ['Bedroom', '2.82 × 3.37 m'], ['Master bedroom', '2.97 × 3.75 m'], ['Toilet', '1.82 × 1.55 m']]),
  t('25bhk-t2-ext', '25bhk', '2.5 BHK · Type 2 · Extended balcony', 'B & D', 78.56, 72.38, [['Living room', '3.00 × 3.97 m'], ['Balcony', '3.00 × 1.05 m'], ['Kitchen / Dining', '2.64 × 2.68 m'], ['Lounge', '2.10 × 3.47 m'], ['Toilet', '1.25 × 2.50 m'], ['Bedroom', '2.82 × 3.37 m'], ['Master bedroom', '2.97 × 3.75 m'], ['Toilet', '1.82 × 1.55 m'], ['Extended balcony', '5.10 × 1.00 m']]),

  // Duplex penthouses — floors 34 (lower) & 35 (upper)
  t('ph1-t1', 'ph', '1 BHK Duplex Penthouse · Type 1', 'C', 66.54, 54.07, [['Living / Dining (34)', '7.87 × 2.91 m'], ['Kitchen (34)', '3.22 × 1.81 m'], ['Powder toilet (34)', '1.01 × 1.02 m'], ['Bedroom (35)', '3.42 × 2.91 m'], ['Terrace (35)', '2.25 × 2.91 m'], ['Toilet (35)', '2.33 × 1.20 m']]),
  t('ph1-t2', 'ph', '1 BHK Duplex Penthouse · Type 2', 'A & E', 65.74, 51.97, [['Living / Dining (34)', '2.91 × 4.66 m'], ['Kitchen (34)', '2.20 × 4.12 m'], ['Powder toilet (34)', '1.20 × 1.42 m'], ['Bedroom (35)', '2.91 × 3.54 m'], ['Terrace (35)', '2.90 × 1.63 m'], ['Toilet (35)', '1.20 × 2.34 m']]),
  t('ph2-t1', 'ph', '2 BHK Duplex Penthouse · Type 1', 'A & E', 99.29, 78.59, [['Living / Dining (34)', '3.00 × 3.71 m'], ['Kitchen (34)', '4.67 × 3.01 m'], ['Terrace + extended terrace (34)', '3.00 × 1.05 m · 6.70 × 1.00 m'], ['Bedroom (34)', '3.20 × 3.02 m'], ['Toilet (34)', '2.20 × 1.30 m'], ['Lounge (35)', '4.67 × 2.15 m'], ['Terrace (35)', '3.00 × 1.97 m'], ['Bedroom (35)', '3.20 × 3.02 m'], ['Toilet (35)', '2.20 × 1.30 m']]),
  t('ph3-t1', 'ph', '3 BHK Duplex Penthouse · Type 1', 'A & E', 119.85, 98.04, [['Foyer (34)', '1.05 × 2.98 m'], ['Living (34)', '3.00 × 4.28 m'], ['Dining / Kitchen (34)', '4.60 × 2.78 m'], ['Utility (34)', '2.35 × 1.35 m'], ['Terrace (34)', '3.00 × 1.05 m'], ['Bedroom (34)', '3.55 × 2.75 m'], ['Cloak room (35)', '1.05 × 3.26 m'], ['Lounge (35)', '3.00 × 2.22 m'], ['Bedroom (35)', '3.55 × 2.78 m'], ['Bedroom (35)', '3.55 × 2.75 m'], ['Terrace (35)', '3.00 × 1.79 m'], ['Toilets', '3']]),
  t('ph3-t1-ext', 'ph', '3 BHK Duplex Penthouse · Type 1 · Extended balcony', 'A & E', 125.52, 103.51, [['Foyer (34)', '1.05 × 2.98 m'], ['Living (34)', '3.00 × 4.28 m'], ['Dining / Kitchen (34)', '4.60 × 2.78 m'], ['Utility (34)', '2.35 × 1.35 m'], ['Terrace + extended terrace (34)', '3.00 × 1.05 m · 5.47 × 1.00 m'], ['Bedroom (34)', '3.55 × 2.74 m'], ['Cloak room (35)', '1.05 × 3.26 m'], ['Lounge (35)', '3.00 × 2.22 m'], ['Bedroom (35)', '3.55 × 2.78 m'], ['Bedroom (35)', '3.55 × 2.75 m'], ['Terrace (35)', '3.00 × 1.79 m'], ['Toilets', '3']]),
  t('ph3-t2', 'ph', '3 BHK Duplex Penthouse · Type 2', 'B & D', 144.62, 121.62, [['Foyer (34)', '2.16 × 1.41 m'], ['Living (34)', '4.52 × 4.52 m'], ['Dining / Kitchen (34)', '4.59 × 4.01 m'], ['Utility (34)', '1.96 × 1.65 m'], ['Terrace + extended terrace (34)', '1.05 × 2.90 m · 1.00 × 5.06 m'], ['Bedroom (34)', '4.10 × 2.75 m'], ['Foyer (35)', '1.95 × 2.42 m'], ['Terrace (35)', '2.15 × 2.90 m'], ['Bedroom (35)', '4.53 × 2.90 m'], ['Dressing (35)', '2.68 × 2.42 m'], ['Bedroom (35)', '4.10 × 2.75 m'], ['Toilets', '3 + powder']]),
  t('ph3-t3', 'ph', '3 BHK Duplex Penthouse · Type 3', 'B & D', 97.41, 80.32, [['Living / Dining (34)', '3.90 × 3.05 m'], ['Kitchen (34)', '1.82 × 4.15 m'], ['Balcony (34)', '1.05 × 3.05 m'], ['Bedroom (34)', '3.48 × 3.21 m'], ['Bedroom (35)', '3.72 × 3.05 m'], ['Terrace (35)', '1.05 × 3.05 m'], ['Bedroom (35)', '3.48 × 3.21 m'], ['Toilets', '2']]),
  t('ph3-t4', 'ph', '3 BHK Duplex Penthouse · Type 4', 'C', 142.88, 119.84, [['Living / Dining (34)', '4.00 × 4.38 m'], ['Kitchen (34)', '2.34 × 3.91 m'], ['Terrace (34)', '1.05 × 2.90 m'], ['Bedroom (34)', '3.24 × 2.94 m'], ['Bedroom (34)', '3.51 × 2.94 m'], ['Family room (35)', '3.96 × 5.28 m'], ['Terraces (35)', '2.50 × 2.88 m · 1.10 × 2.94 m'], ['Bedroom (35)', '4.87 × 2.94 m'], ['Toilets', '3']]),
  t('ph3-t5', 'ph', '3 BHK Duplex Penthouse · Type 5', 'C', 131.67, 111.71, [['Living / Dining (34)', '4.59 × 4.22 m'], ['Kitchen (34)', '4.08 × 2.10 m'], ['Utility (34)', '1.39 × 1.75 m'], ['Terrace (34)', '2.90 × 1.05 m'], ['Bedroom (34)', '2.93 × 3.95 m'], ['Bedroom (35)', '2.93 × 3.95 m'], ['Bedroom (35)', '4.20 × 3.38 m'], ['Dressing / toilet (35)', '2.68 × 3.39 m'], ['Terrace (35)', '3.00 × 2.90 m'], ['Toilets', '3 + powder']]),
  t('ph4-t1', 'ph', '4 BHK Duplex Penthouse · Type 1', 'A & E', 186.94, 164.22, [['Foyer & store (34)', '1.05 × 1.40 m · 1.65 × 1.25 m'], ['Kitchen / Dining (34)', '4.20 × 2.78 m'], ['Living (34)', '3.00 × 5.87 m'], ['Terrace + extended terrace (34)', '3.00 × 1.05 m · 5.40 × 1.00 m'], ['Bedroom (34)', '3.55 × 2.74 m'], ['Master bedroom (34)', '2.90 × 5.02 m'], ['Cloak room & foyer (35)', '1.65 × 1.35 m · 3.00 × 1.85 m'], ['Terraces (35)', '3.00 × 4.02 m · 3.55 × 1.05 m · 2.90 × 1.05 m'], ['Bedroom (35)', '3.55 × 4.87 m'], ['Bedroom (35)', '2.90 × 4.12 m'], ['Toilets', '4']]),
  t('ph4-t2', 'ph', '4 BHK Duplex Penthouse · Type 2', 'A & E', 181.47, 156.31, [['Living room (34)', '3.35 × 5.12 m'], ['Dining (34)', '3.05 × 3.85 m'], ['Kitchen (34)', '3.05 × 2.17 m'], ['Utility (34)', '1.10 × 2.17 m'], ['Terrace, balcony & extended balcony (34)', '3.05 × 1.05 m · 3.05 × 1.05 m · 5.80 × 1.00 m'], ['Bedrooms (34)', '3.15 × 3.33 m × 2'], ['Cloak room (35)', '1.00 × 2.57 m'], ['Terrace (35)', '3.05 × 2.38 m'], ['Bedroom (35)', '3.15 × 4.80 m'], ['Bedroom (35)', '6.52 × 3.33 m'], ['Toilets', '4']]),
  t('ph4-t3', 'ph', '4 BHK Duplex Penthouse · Type 3', 'B & D', 220.35, 192.38, [['Living / Dining (34)', '6.57 × 5.20 m'], ['Kitchen (34)', '3.70 × 2.82 m'], ['Terrace (34)', '2.05 × 5.20 m'], ['Bedroom (34)', '3.37 × 2.82 m'], ['Bedroom (34)', '5.62 × 2.90 m'], ['Balcony (34)', '1.05 × 2.90 m'], ['Family room (35)', '4.15 × 5.20 m'], ['Terraces (35)', '2.42 × 5.20 m · 1.05 × 2.82 m · 1.05 × 2.90 m'], ['Bedroom (35)', '5.72 × 3.02 m'], ['Bedroom (35)', '4.72 × 2.90 m'], ['Toilets', '4']]),
  t('ph4-t4', 'ph', '4 BHK Duplex Penthouse · Type 4', 'C', 187.87, 168.99, [['Living (34)', '3.66 × 3.55 m'], ['Kitchen (34)', '4.15 × 2.97 m'], ['Dining (34)', '2.75 × 3.55 m'], ['Balconies (34)', '6.30 × 1.05 m · 6.10 × 1.00 m · 3.95 × 1.05 m'], ['Bedroom (34)', '4.00 × 4.25 m'], ['Bedroom (35)', '3.05 × 3.62 m'], ['Bedroom (35)', '3.15 × 3.90 m'], ['Bedroom (35)', '4.00 × 4.25 m'], ['Terraces (35)', '3.55 × 1.05 m · 4.00 × 1.05 m'], ['Toilet / dressing', '3 + powder']]),
  t('ph4-t5', 'ph', '4 BHK Duplex Penthouse · Type 5', 'B & D', 148.87, 123.36, [['Living / Dining (34)', '3.34 × 4.30 m'], ['Kitchen / Dining (34)', '3.18 × 4.15 m'], ['Terrace (34)', '1.05 × 3.00 m'], ['Bedroom (34)', '3.40 × 2.82 m'], ['Bedroom (34)', '3.72 × 2.82 m'], ['Bedroom (35)', '5.52 × 3.00 m'], ['Bedroom (35)', '4.27 × 2.82 m'], ['Terraces (35)', '1.05 × 3.00 m · 2.10 × 2.82 m'], ['Toilets', '3 + powder']]),
].map((x) => [x.id, x]));

export const SQFT = 10.7639;
export const toSqft = (m2: number) => Math.round(m2 * SQFT);
