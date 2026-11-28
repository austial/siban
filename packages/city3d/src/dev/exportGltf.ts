import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { indexBuilding, type Building, type FloorId } from '../building';

// DEV tool: export a building's explorer model as a GLB in the glTF naming convention
// (see createGltfModel): what is visible now, without the ground, the city surroundings or
// anything that moves. Each mesh keeps its userData (kind: tower / podium / balcony) as glTF
// extras. Optionally adds pick-only `unit:<id>` boxes for homes on chosen floors, the way an
// architect would name each home's geometry.

export interface ExportOptions {
  /** add pick-only unit:<id> nodes for homes on these floors */
  namedUnitFloors?: FloorId[];
  /** object names / userData.kind values to leave out */
  exclude?: (o: THREE.Object3D) => boolean;
}

export async function exportBuildingGlb(root: THREE.Object3D, building: Building, opts: ExportOptions & { pickables?: THREE.Object3D[] } = {}): Promise<ArrayBuffer> {
  const pickSet = new Set(opts.pickables ?? []);
  const ix = indexBuilding(building);
  const skip = (o: THREE.Object3D) =>
    o.name === 'surroundings' || o.userData.kind === 'ground' || o.userData.moving || o.userData.pickOnly || !!opts.exclude?.(o);
  // copy the visible, static model
  const out = new THREE.Group();
  out.name = building.id;
  const visit = (src: THREE.Object3D, parent: THREE.Object3D) => {
    if (!src.visible || skip(src)) return;
    const copy = src.clone(false);
    copy.userData = { ...src.userData };
    // say which meshes a click can hit, so a loader reproduces the model's picking
    if ((src as THREE.Mesh).isMesh && opts.pickables) copy.userData.pickable = pickSet.has(src);
    // glTF has no flat shading: bake it into per-face normals
    const mesh = copy as THREE.Mesh;
    const mats = mesh.isMesh ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    if (mats.some((m) => (m as THREE.MeshStandardMaterial).flatShading)) {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      g.computeVertexNormals();
      mesh.geometry = g;
    }
    parent.add(copy);
    for (const c of src.children) visit(c, copy);
  };
  for (const c of root.children) visit(c, out);

  if (opts.namedUnitFloors?.length) {
    const units = new THREE.Group();
    units.name = 'units';
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const want = new Set(opts.namedUnitFloors.map(String));
    for (const u of building.units) {
      if (!want.has(String(u.floor))) continue;
      const y0 = ix.floorBase(u.levels[0]);
      const y1 = ix.floorBase(u.levels[u.levels.length - 1]) + ix.floorHeight(u.levels[u.levels.length - 1]);
      const node = new THREE.Group();
      node.name = `unit:${u.id}`;
      node.userData = { pickOnly: true };
      const e = 0.08; // inset, as the loader's own pick volumes
      const m = new THREE.Mesh(new THREE.BoxGeometry(u.rect.x[1] - u.rect.x[0] - 2 * e, y1 - y0 - 2 * e, u.rect.y[1] - u.rect.y[0] - 2 * e), mat);
      const [x, y, z] = ix.toScene((u.rect.x[0] + u.rect.x[1]) / 2, (y0 + y1) / 2, (u.rect.y[0] + u.rect.y[1]) / 2);
      m.position.set(x, y, z);
      node.add(m);
      units.add(node);
    }
    out.add(units);
  }
  out.updateMatrixWorld(true);
  const glb = await new GLTFExporter().parseAsync(out, { binary: true, onlyVisible: true, maxTextureSize: 2048 });
  return glb as ArrayBuffer;
}
