# @austial/city3d

The plain Three.js engine for 3D building sites on a real city map. No framework needed; the shared React views live in `@austial/city3d-react`.

## A building is a plugin

Everything a view shows comes from one object implementing `Building` (`src/building.ts`):

| Part | What it holds |
| --- | --- |
| `site` | the plan point at the scene origin (`center`) and the plot (`envelope`), in plan metres (x east, y south) |
| `floors` | every level: `id`, `label`, `group` (floor-rail heading), `base` and `height` (m), `kind` (`basement` / `podium` / `residential` / `roof`), optional `plan`, `notes`, `focusY`, `muted`, `short` |
| `roofY`, `floorHeight` | top of the roof slab; storey height used to stack duplexes |
| `masses`, `podium` | tower footprints and the podium rectangle + top: floor highlights, camera flights, default city massing |
| `categories`, `unitTypes`, `units` | home categories (label, colour), types (plan, areas, rooms) and every home (`rect`, `levels`, `side`, `block`) |
| `amenities`, `tour` | hotspots with a gallery and a camera `view`; the tour order |
| `views`, `viewKeys`, `structureViews` | camera presets (`home` required), the order of view buttons/digit keys, cameras for basements and lifts |
| `features` | `basements`, `lifts`, `dollhouse`, `tour`: a missing feature hides its controls |
| `createModel(renderer)` | the detailed model (`BuildingModel`) |
| `createCityModel(ctx)` | optional low-detail model for the city map (default: `defaultCityModel`) |
| `city`, `ui` | city-map label/camera/kind; copy for the shared views |
| `resolvePick(hit, index)` | optional custom picking (default: height → floor, point → home) |

`validateBuilding(b)` lists every problem; `createExplorer` and `createCityMap` assert it. `indexBuilding(b)` gives the derived lookups (floor by id or height, homes on a floor, home at a point, plan → scene).

## Views

```ts
import { createExplorer, createCityMap, createInterior } from '@austial/city3d';

const xp = createExplorer(el, building, { onUnitSelect, onFloorSelect, onVerse, ... });
const map = createCityMap(el, cityData, building, hooks, { presets, presetKeys, overview });
const home = createInterior(el, building.unitTypes[typeId]);   // the dollhouse
```

## Building a model

- **In code:** `createModelBase(renderer, building)` gives a root, ground, night glow (`base.night(mat, night, day)`), per-frame animation, city surroundings and default ghosted structure views. Add geometry with `createPlanKit(site.center)` (`planBox`, `uvBox` for facades tiled to scale, `flat`, `trees`, `sign`) through `base.addBuilding(obj, kind)` / `base.addSite(obj)`, and return `base.model`.
- **From a glTF:** `createModel: (r) => createGltfModel(r, building, { url: '/models/x.glb' })`. Name nodes `unit:<id>` and `floor:<id>`; homes without a node get invisible pick volumes from the data (a DEV warning lists them). `extras.kind` (`tower` / `podium` / `balcony` …) and `extras.pickable` on nodes reproduce a design's picking. `__check3d.exportGlb()` exports a code-built building in this convention.

## Engine pieces

`planFlight` (camera flights that route round buildings), `createSurfaceZoom` (zoom toward the surface under the pointer), `createKeyboardNav`, `buildSurroundings` (OpenStreetMap city data), `textures` (canvas textures: facades, signs that fit their text, roads, courts…).

## DEV tools: `@austial/city3d/dev`

Import it behind `import.meta.env.DEV` and call `installTextAudit()` + `exposeCheck3d()` before rendering. `window.__check3d`: `run(scene)` (rendering, integrity, placement, motion, camera and text checks), `findView(scene, { at, r, face })` (best camera angle to show something), `exportGlb(opts)`. Headless runners are in `tools/parity`.

## Build and test

`pnpm build` (tsup: ESM + `.d.ts`), `pnpm test` (Vitest + happy-dom), `pnpm typecheck`. Apps consume the TypeScript source through the `source` export condition.
