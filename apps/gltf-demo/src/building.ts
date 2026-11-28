import { createGltfModel, type Building } from '@austial/city3d';
import { SIBAN } from '@austial/siban/building';

// Siban's data (floors, homes, amenities, tour, views) with the model loaded from a glTF
// instead of built in code. The GLB has the shell (with tower/podium/balcony kinds as extras)
// and unit:<id> nodes for homes on floors 2–20; the others fall back to data volumes.
export const SIBAN_GLTF: Building = {
  ...SIBAN,
  id: 'siban-gltf',
  createModel: (renderer) => createGltfModel(renderer, SIBAN_GLTF, {
    url: '/models/siban.glb',
    onLoad: (info) => { (window as unknown as { __gltfInfo: unknown }).__gltfInfo = info; },
  }),
  // the export holds only what is visible in the normal view: no basement or lift geometry
  features: { ...SIBAN.features, basements: false, lifts: false },
  createCityModel: undefined, // the city map uses the default massing
};
