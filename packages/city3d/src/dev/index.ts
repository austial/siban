// @austial/city3d/dev — DEV-only 3D checker for the verify-3d skill. Import behind
// `import.meta.env.DEV` so production builds leave it out.
export * from './check3d';
export { exportBuildingGlb, type ExportOptions } from './exportGltf';
