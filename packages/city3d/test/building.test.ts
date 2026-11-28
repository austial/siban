import { describe, it, expect } from 'vitest';
import { validateBuilding, assertBuilding, indexBuilding, defaultResolvePick } from '../src/building';
import { testBuilding } from './fixtures';

describe('validateBuilding', () => {
  it('accepts a complete building', () => {
    expect(validateBuilding(testBuilding())).toEqual([]);
    expect(() => assertBuilding(testBuilding())).not.toThrow();
  });

  it('reports every missing required part', () => {
    const errs = validateBuilding({} as never);
    for (const part of ['id and name', 'site.center', 'site.envelope', 'floors', 'roofY', 'floorHeight', 'masses', 'views.home', 'createModel']) {
      expect(errs.some((e) => e.includes(part))).toBe(true);
    }
  });

  it('catches duplicate and overlapping floors', () => {
    const b = testBuilding();
    b.floors.push({ ...b.floors[2] });
    b.floors.push({ id: 9, label: 'x', group: 'Homes', base: 5, height: 3, kind: 'residential' });
    const errs = validateBuilding(b);
    expect(errs.some((e) => e.includes('listed twice'))).toBe(true);
    expect(errs.some((e) => e.includes('overlap'))).toBe(true);
  });

  it('catches homes that point at unknown types or floors', () => {
    const b = testBuilding();
    b.units[0] = { ...b.units[0], typeId: 'nope' };
    b.units[1] = { ...b.units[1], levels: [1, 99] };
    b.units[2] = { ...b.units[2], rect: { x: [5, 5], y: [0, 1] } };
    const errs = validateBuilding(b);
    expect(errs.some((e) => e.includes('unknown type nope'))).toBe(true);
    expect(errs.some((e) => e.includes('level 99'))).toBe(true);
    expect(errs.some((e) => e.includes('empty footprint'))).toBe(true);
  });

  it('checks tour stops against amenities and the unit-type categories', () => {
    const b = testBuilding({ tour: ['overview', 'pool'], unitTypes: { t1: { id: 't1', category: 'zzz', name: 'x', plan: '', bup: 1, rera: 1, rooms: [] } } });
    const errs = validateBuilding(b);
    expect(errs.some((e) => e.includes('tour stop pool'))).toBe(true);
    expect(errs.some((e) => e.includes('unknown category zzz'))).toBe(true);
    expect(() => assertBuilding(b)).toThrow(/Invalid building "test"/);
  });
});

describe('indexBuilding', () => {
  const ix = indexBuilding(testBuilding());
  it('maps heights to floors, clamping below the lowest and above the roof', () => {
    expect(ix.floorFromHeight(-10)).toBe('B1');
    expect(ix.floorFromHeight(-0.1)).toBe('B1');
    expect(ix.floorFromHeight(1)).toBe('G');
    expect(ix.floorFromHeight(4)).toBe(1);
    expect(ix.floorFromHeight(12.5)).toBe(3);
    expect(ix.floorFromHeight(16)).toBe('T');
    expect(ix.floorFromHeight(400)).toBe('T');
  });
  it('lists floors bottom-up and looks up bases and heights', () => {
    expect(ix.floorsUp.map((f) => f.id)).toEqual(['B1', 'G', 1, 2, 3, 4, 'T']);
    expect(ix.floorBase(3)).toBe(10);
    expect(ix.floorHeight('G')).toBe(4);
  });
  it('finds homes on a floor and the nearest within tolerance', () => {
    expect(ix.unitsOnFloor(2)).toHaveLength(4);
    expect(ix.unitAt(2, 4, 4)?.id).toBe('A-201');
    expect(ix.unitAt(2, 9.5, 4, 1)?.id).toBe('A-201'); // in the gap, 0.5 m away
    expect(ix.unitAt(2, 40, 40)).toBeNull();
  });
  it('counts duplex upper levels as on that floor', () => {
    const b = testBuilding();
    b.units = [{ ...b.units[0], id: 'PH', floor: 3, levels: [3, 4] }];
    const i = indexBuilding(b);
    expect(i.unitsOnFloor(4).map((u) => u.id)).toEqual(['PH']);
    expect(i.unit('PH')?.floor).toBe(3);
  });
  it('converts plan to scene coordinates around the site centre', () => {
    expect(ix.toScene(10, 5, 10)).toEqual([0, 5, 0]);
    expect(ix.toScene(0, 0, 20)).toEqual([-10, 0, 10]);
  });
});

describe('defaultResolvePick', () => {
  const ix = indexBuilding(testBuilding());
  const hit = (o: object) => ({ kind: 'tower', userData: {}, px: 4, py: 4, y: 8, upFacing: false, ...o });
  it('a facade hit on a residential floor selects the home there', () => {
    expect(defaultResolvePick(hit({ y: 8 }), ix)).toMatchObject({ floor: 2, unit: { id: 'A-201' } });
  });
  it('a podium hit selects the podium floor, a basement mesh its level', () => {
    expect(defaultResolvePick(hit({ kind: 'podium', y: 2 }), ix)).toEqual({ floor: 'G' });
    expect(defaultResolvePick(hit({ kind: 'basement', userData: { level: 'B1' } }), ix)).toEqual({ floor: 'B1' });
  });
  it('a floor plate hit uses the plate floor', () => {
    expect(defaultResolvePick(hit({ kind: 'floorplate', userData: { floor: 3 }, px: 14, py: 14 }), ix)).toMatchObject({ floor: 3, unit: { id: 'A-304' } });
  });
});
