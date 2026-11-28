---
name: build-3d
description: Rules for building or changing a 3D building or the city3d engine so it comes out right first time — the Building plugin interface, placement, signs and text, real-world positions, camera views and flights, zoom, motion, glTF, performance. Use before adding a new building, or writing or editing a model, prop, sign, texture, camera move, tour stop or animation in packages/city3d*, apps/*/src/building, or the map/plan data they load. verify-3d checks the result afterwards.
---

# Build a 3D model

Every rule below is a defect this project already shipped and had to fix. Build to the rules, then finish with **verify-3d**: the change is done when that skill is green.

## A new building is a plugin

A building is an object implementing `Building` (`packages/city3d/src/building.ts`) in its app's `src/building/`. Every view (explorer, city map, panels, dollhouse, tour) comes from `@austial/city3d` + `@austial/city3d-react` and looks the same for every building; the plugin supplies values only. Start from `apps/siban/src/building/siban.ts` (code-built) or `apps/gltf-demo/src/building.ts` (glTF).

1. **Data first:** site centre and envelope, every floor (`base`, `height`, `kind`, `group`, `label`, optional `plan`, `notes`, `focusY`), tower `masses`, `podium`, unit types and categories, every home (`rect`, `levels`, `side`), amenities with `hotspot`, `tour`, camera `views`. `validateBuilding` runs when a view is created and names every gap.
2. **Model:** `createModel(renderer)` returns a `BuildingModel`. Build it on `createModelBase` (root, ground, night glow, animation, city surroundings, default ghosted structure views) with `createPlanKit` helpers in plan coordinates, or `createGltfModel(renderer, building, { url })`. Tag pickable meshes with `userData.kind` (`tower`, `podium`, `balcony`, `basement`); add a `resolvePick` only when the default floor/home mapping is not enough.
3. **glTF:** name each home's node `unit:<id>` and each floor's `floor:<id>` (ids as in the data; the loader copes with GLTFLoader stripping `:`, `/`, `.`). Homes without a node get invisible pick volumes from the data and a DEV warning lists them. Put `extras.kind` and `extras.pickable` on nodes so picking matches the design (`__check3d.exportGlb` writes both). glTF has no flat shading or anisotropy: the exporter bakes flat normals, the loader restores anisotropy and shadows.
4. **City map:** `cityDataUrl` (from `tools/scripts/build_giftcity.py --app <dir>`), a `city.view` camera, a `city.labelHtml`, and either `createCityModel` or the default massing from `masses` + `podium`. Area presets (parks, gates, districts) belong to the app, passed to `CityMapView`.
5. **Copy and theme:** `ui` (intro, price note, keys, logo, address, plate labels, view labels, duplex level names). Theme the shared views only through the `:root` tokens in `@austial/city3d-react/styles.css`.

## Before you model

1. **Find the source.** Size and position come from a drawing, plan or map: the brochure plans (`public/img/plans`, `units`), the traced plan JSON, the OpenStreetMap data in `giftcity.json`. Write in a comment which one each number came from. A guessed value is marked as approximate in the code and the README.
2. **Use the real units and frames.** Metres. Plan coordinates (x east, y south) go through `kit.W(px, h, py)` → scene `(px − site.center.x, h, py − site.center.y)`. Heights come from the building's floors (`indexBuilding(b).floorBase(f)`, `roofY`). The city data is true north; models are plan-aligned and the surroundings turn by the site angle.
3. **Check scale** against known sizes: door 2.1 m, storey 3.15 m (ground 5.4 m), car 4.4 × 1.9 m, lane 3.5 m, bed 2.0 × 1.8 m, WC 0.7 m deep.

## Placement (nothing floats, nothing is buried)

- **Everything stands on something.** A post reaches the ground, a beam sits on posts, slats sit on beams, a sign is fixed flush to the surface it hangs on. Compute the mounting point from the support's own geometry, not a fixed offset: the crown wordmarks floated 25 cm in front of fins that stood 0.65 m proud of the wall.
- **Things below ground are deliberate.** Mark a group meant to be underground with `userData.belowGround = true` (basements), and something meant to hang with `userData.floats = true` (light beams, lift cars on ropes). verify-3d flags anything unmarked.
- **Nothing passes through anything.** Furniture stays inside walls, a bridge ends at the facades, a car keeps to its road.
- **Real-world features sit on the real thing they belong to.** A gate is on its road, spans the full width (both carriageways of a dual road) and faces across it; a ramp meets the road at its level; a pin sits on its plot. Snap a rough estimate (brochure pixel, affine fit) onto the real geometry: `place_gates` in `tools/scripts/build_giftcity.py` is the pattern. A brochure position alone was 100 m off.

## Signs and text

- **Fit text to its plate.** Shrink the font with `measureText` until it fits with a margin, as `plateSignTexture`, `shopSignTexture` and `gateSignTexture` do; never let `fillText` run past the canvas (the text audit catches it).
- **Readable from where people read it.** Size letters for the viewing distance (about 1 m of letter height per 100 m), dark plate behind light text or the reverse (≥ 4.5:1), the same art on both faces of a two-sided sign so the back is not mirrored, facing the road or viewer it serves. Lit signs get an `emissiveMap` and a `nightMats` entry so they read at dusk.
- **HTML labels** sit above their object, stay ≥ 10 px, hide when the object is behind a building, and say ≈ when the position is approximate. Wayfinding labels (gates, Siban) show at any distance; everything else fades out with distance.

## Camera: views, tours, flights, zoom

- **Pick an angle by measuring, not by eye.** For a fly-to or tour stop, run `__check3d.findView('explorer', { at: [x, y, z], r, face })` on the dev server and use the top result's `off` (aim for `vis` ≥ 0.8). Then look at it: if another top-5 result frames the subject better (signs readable, context visible), take that one. Put the framed point in `view.at` when it differs from the hotspot. Fixed hand-written offsets left the Techverse stop staring at a tower wall.
- **Frame the thing itself:** its whole footprint in view, at 20–45° elevation, nothing between the camera and it, and nothing important under the caption, which sits bottom-left.
- **Flights never cut through geometry.** The explorer's `flyTo` routes round every tower in `masses` and the podium with `planFlight` (`packages/city3d/src/flightPath.ts`); a building's masses must cover its real towers. A straight lerp between two views went through a tower.
- **Zoom toward what is under the pointer.** New 3D views use `createSurfaceZoom` (`packages/city3d/src/surfaceZoom.ts`) with `surfaces` set to their big solid meshes, and call its `update(dt)` before `controls.update()`. Limits are measured from that surface. OrbitControls' own wheel zoom stalls short of the target.
- **Limits on every camera:** `minDistance` > 0, a finite `maxDistance`, `maxPolarAngle` ≤ 90° unless the ground is see-through (then set `scene.userData.allowCameraBelow`), and a near plane that follows the zoom (`near ≈ distance × 0.01`, clamped) so close-ups don't clip.

## Motion

- **Moving things follow a path and keep going.** Cars run on the road graph, continue into a connecting road at a junction and turn round at a dead end; they never respawn somewhere else (that showed as teleporting). Lift cars stay in their shafts. Cars drive on the left.
- **Believable speeds:** cars 8–16 m/s, lifts 3–4.5 m/s. verify-3d errors above 45 m/s.
- **Time-step everything** with `dt` from the loop, clamped (`Math.min(dt, 0.05)`), so a slow frame doesn't jump.

## Performance and hygiene

- **Repeated parts are one `InstancedMesh`** (trees, fins, slats, cars, loungers) and static parts share materials; budget about 2,500 draw calls per frame.
- **Textures are drawn on canvas** in `packages/city3d/src/textures.ts`, not shipped as files; world-space UV tiles (`FACADE_TILE`, `CITY_TILE`) keep facades to scale.
- **Every geometry, material and texture is disposed** with its scene (`track(...)` in `surroundings.ts`, `dispose()` in each scene).
- **Dynamic `import()` is not allowed** in scene code: the obfuscated build breaks its paths. Import statically.
- **A new 3D scene registers itself** with the checker in DEV (`window.__check3dTargets`) and removes itself in `dispose()`, as `explorer`, `city` and `interior` do.
- **Engine changes keep every app identical** unless the change is meant to show: prove it with the parity tools (verify-3d step 5).

## Finish

Run **verify-3d**, and in its report say for each new or changed model: its source, the shot list you looked at, and anything approximate. Add a line to the README when the model changes what a visitor sees.
