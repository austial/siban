export type Category = 'studio' | '1bhk' | '2bhk' | '25bhk' | 'ph';

export interface CategoryInfo {
  label: string;
  color: string;
}

export interface UnitType {
  id: string;
  category: Category;
  name: string;
  blocks: string;
  bup: number;
  rera: number;
  /** [room name, dimension text] */
  rooms: [string, string][];
  plan: string;
}

export interface Unit {
  id: string;
  block: string;
  floor: number;
  levels: number[];
  no: string;
  side: 'N' | 'S' | 'E' | 'W';
  corner?: 'N' | 'S' | 'E' | 'W';
  rect: { x: [number, number]; y: [number, number] };
  typeId: string;
  category: Category;
  facing: string;
  status: 'available' | 'sold' | 'hold';
  /** the brochure plan drawing mirrored at this position */
  mirror?: boolean;
  /** the way the entrance faces, when not towards the corridor (corner homes) */
  entry?: 'n' | 's' | 'e' | 'w';
}

export interface Verse {
  id: string;
  name: string;
  tagline: string;
  color: string;
  image: string;
  /** artist's impressions from the brochure, shown as a gallery */
  gallery: { src: string; caption: string }[];
  summary: string;
  items: string[];
  hotspot: { x: number; y: number; h: number };
  /** camera offset from the framed point (`at`, default the hotspot) for fly-to and the tour */
  view: { dx: number; dy: number; dz: number; at?: { x: number; y: number; h: number } };
}

export type FloorId = number | 'G' | 'T' | 'B1' | 'B2' | 'B3' | 'B4';
