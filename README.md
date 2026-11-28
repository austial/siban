# city3d monorepo

3D building sites on a real city map. The engine lives in packages; each building site is an app.

| Path | What it is |
| --- | --- |
| `apps/siban` | The Siban, GIFT City website (see its README); its building plugin is exported as `@austial/siban/building` |
| `apps/gltf-demo` | Siban loaded from a glTF instead of code: proves glTF buildings look and pick the same (:5180) |
| `packages/city3d` | `@austial/city3d`: the plain Three.js engine (city map, building explorer, dollhouse, tour, zoom, flights, labels) |
| `packages/city3d-react` | `@austial/city3d-react`: the React panels and controls every building shares |
| `tools/scripts` | Python data tools: OpenStreetMap city builder and brochure plan tracer (`--app <dir>`) |
| `tools/parity` | Headless checks: screenshot parity against a baseline, verify-3d per shot, full-tour flight safety |

```bash
pnpm install
pnpm dev            # Siban on http://localhost:5178
pnpm build          # every package and app
pnpm test           # unit tests
pnpm typecheck
```

Nothing is published: apps use the packages through workspace links. Changesets tracks package versions and changelogs (`pnpm changeset`).

## Add a building

1. **App:** copy `apps/gltf-demo` (smallest) to `apps/<name>`; set its package name and dev port.
2. **Data:** `python3 tools/scripts/build_giftcity.py --app apps/<name>` for the city around the plot (edit the bounding box, plot way and landmarks at the top of the script); trace home plans with `python3 tools/scripts/trace_plans.py --app apps/<name>`.
3. **Plugin:** `apps/<name>/src/building.ts` exporting a `Building` (see `packages/city3d/README.md`): floors, masses, homes, amenities, tour, views, and `createModel` from a glTF (`createGltfModel`) or code (`createModelBase` + `createPlanKit`). `validateBuilding` names anything missing.
4. **Page:** `City3DProvider` + `ExplorerView` / `CityMapView` / `DollhouseViewer`; theme with `:root` tokens.
5. **Check:** follow the `verify-3d` skill: `node tools/parity/check.mjs <url>` and `node tools/parity/tour.mjs <url>`. The `build-3d` skill has the rules every model follows.

## Checks

| Command | What it proves |
| --- | --- |
| `node tools/parity/check.mjs <url>` | the 3D checker passes on every scene and state of an app (rendering, text, placement, motion, camera) |
| `node tools/parity/tour.mjs <url>` | the whole tour never puts the camera inside a building |
| `node tools/parity/shoot.mjs <url> <dir>` + `compare.mjs <a> <b> 0.05` | a refactor changed no pixel and no camera (moving cars hidden) |
| `node tools/parity/gltf-compare.mjs <code url> <gltf url> <dir>` | a glTF building renders and picks like its code-built twin |
| `node tools/parity/export-glb.mjs <url> <out.glb> 2-20` | export a code-built building as a GLB in the naming convention |
