// @austial/city3d — the plain Three.js engine for 3D building sites on a real city map.
export * as textures from './textures';
export { setMaxAnisotropy, FACADE_TILE, CITY_TILE } from './textures';
export { createKeyboardNav, type KeyNavOptions, type KeyboardNav } from './keyboardNav';
export { createSurfaceZoom, type SurfaceZoomOptions } from './surfaceZoom';
export { planFlight, type FlightOptions } from './flightPath';
export { buildSurroundings, MAJOR_ROADS, type CityData, type SurroundLabel, type SurroundOptions, type Surroundings } from './surroundings';
export { createInterior, type DollhouseType, type InteriorApi, type LevelView } from './dollhouse/interior';
export {
  buildPlanModel, loadPlan, loadPlanTexture, setPlanBase, WALL_H, SLAB,
  type PlanData, type PlanLevel, type Rect, type Furn, type Side,
} from './dollhouse/planModel';
export type { CheckTarget } from './checkTarget';
export { DEV } from './env';
export {
  indexBuilding, defaultResolvePick, validateBuilding, assertBuilding,
  type Building, type BuildingModel, type BuildingIndex, type BuildingUI, type FloorDef, type FloorId, type UnitDef, type UnitTypeDef,
  type CategoryDef, type AmenityDef, type CameraView, type Rect2, type XYH, type CityModelContext, type PickHit, type PickResult,
} from './building';
export { createExplorer, type ExplorerHooks } from './explorer';
export {
  createCityMap, defaultCityModel, siteOf,
  type CityHooks, type CityMapOptions, type CityPreset, type CityPresetDef, type PresetTarget, type BuildingInfo,
} from './cityMap';
export type Explorer = ReturnType<typeof import('./explorer').createExplorer>;
export type CityMap = ReturnType<typeof import('./cityMap').createCityMap>;
export { createPlanKit, createModelBase, type PlanKit, type ModelBase } from './kit';
export { createGltfModel, tagGltfNodes, unitPickVolumes, type GltfModel, type GltfModelOptions } from './gltf';
