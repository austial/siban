export const SQFT = 10.7639;
export const toSqft = (m2: number) => Math.round(m2 * SQFT);
export const areaText = (m2: number) => `${m2.toFixed(2)} m² (${toSqft(m2).toLocaleString('en-IN')} sq.ft.)`;
