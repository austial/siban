import { describe, it, expect } from 'vitest';
import { validateBuilding, indexBuilding } from '@austial/city3d';
import { SIBAN } from '../src/building/siban';
import { UNITS, unitsOnFloor, unitAt, floorFromHeight, floorBase, ROOF_Y } from '../src/data/layout';

describe('Siban building plugin', () => {
  it('passes the interface validator', () => {
    expect(validateBuilding(SIBAN)).toEqual([]);
  });

  const ix = indexBuilding(SIBAN);
  it('has every home, floor and type of the original layout', () => {
    expect(SIBAN.units).toHaveLength(UNITS.length);
    expect(UNITS.length).toBe(1648); // 31 typical floors of 53, minus refuge floors, plus 34 penthouses
    expect(SIBAN.floors).toHaveLength(4 + 2 + 34 + 1); // B1–B4, G, 1, 2–35, terrace
  });

  it('agrees with the original helpers on every floor', () => {
    for (const f of SIBAN.floors) {
      if (f.id === 'T') { expect(f.base).toBeCloseTo(ROOF_Y, 6); continue; }
      expect(f.base).toBeCloseTo(floorBase(f.id), 6);
      expect(ix.unitsOnFloor(f.id).map((u) => u.id).sort()).toEqual(unitsOnFloor(f.id).map((u: { id: string }) => u.id).sort());
    }
  });

  it('maps heights to the same floors as the original', () => {
    for (let y = -14; y < 125; y += 0.37) expect(String(ix.floorFromHeight(y))).toBe(String(floorFromHeight(y)));
  });

  it('finds the same home at a point as the original', () => {
    for (const u of UNITS.filter((_, i) => i % 37 === 0)) {
      const px = (u.rect.x[0] + u.rect.x[1]) / 2, py = (u.rect.y[0] + u.rect.y[1]) / 2;
      expect(ix.unitAt(u.floor, px, py, 2.4)?.id).toBe(unitAt(u.floor, px, py, 2.4)?.id);
    }
  });
});
