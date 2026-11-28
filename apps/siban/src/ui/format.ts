import { toSqft } from '../data/unitTypes';

export function areaText(m2: number): string {
  return `${m2.toFixed(2)} m² (${toSqft(m2).toLocaleString('en-IN')} sq.ft.)`;
}

export function sqftText(m2: number): string {
  return `${toSqft(m2).toLocaleString('en-IN')} sq.ft.`;
}
