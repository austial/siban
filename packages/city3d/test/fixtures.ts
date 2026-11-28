import * as THREE from 'three';
import type { Building } from '../src/building';

/** A small two-tower test building: B1, G, floors 1–4, roof; four homes per floor. */
export function testBuilding(over: Partial<Building> = {}): Building {
  const floors: Building['floors'] = [
    { id: 'B1', label: 'Basement', group: 'Basements', base: -3, height: 3, kind: 'basement' },
    { id: 'G', label: 'Ground', group: 'Podium', base: 0, height: 4, kind: 'podium' },
    ...[1, 2, 3, 4].map((n) => ({ id: n, label: `Floor ${n}`, group: 'Homes', base: 4 + (n - 1) * 3, height: 3, kind: 'residential' as const })),
    { id: 'T', label: 'Roof', group: 'Roof', base: 16, height: 2, kind: 'roof' },
  ];
  const units: Building['units'] = [];
  for (const f of [1, 2, 3, 4]) for (const [i, x0] of [0, 10].entries()) for (const [j, y0] of [0, 10].entries()) {
    units.push({ id: `A-${f}0${i * 2 + j + 1}`, typeId: 't1', category: 'one', block: 'A', floor: f, levels: [f], no: `0${i * 2 + j + 1}`, side: j ? 'S' : 'N', rect: { x: [x0, x0 + 9], y: [y0, y0 + 9] } });
  }
  return {
    id: 'test', name: 'Test Tower',
    site: { center: { x: 10, y: 10 }, envelope: { x: [0, 20], y: [0, 20] } },
    floors, roofY: 16, floorHeight: 3,
    masses: [{ id: 'A', x: [0, 20], y: [0, 20] }],
    podium: { rect: { x: [0, 20], y: [0, 20] }, top: 4 },
    categories: { one: { label: '1 BHK', color: '#88aaff' } },
    unitTypes: { t1: { id: 't1', category: 'one', name: '1 BHK', plan: '/p.webp', bup: 60, rera: 50, rooms: [['Living', '4 × 3 m']] } },
    units,
    views: { home: { pos: [60, 40, 60], target: [0, 8, 0] } },
    createModel: () => ({ root: new THREE.Group(), pickables: [], update() {}, setNight() {}, setStructureMode() {} }),
    ...over,
  };
}
