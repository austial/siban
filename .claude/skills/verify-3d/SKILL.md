---
name: verify-3d
description: Verify a 3D change end to end before calling it done — rendering, text legibility, placement and motion physics, camera limits, tour flights, and (for refactors) pixel parity. Use after creating or changing anything that ends up in a 3D scene — packages/city3d or city3d-react, a building plugin (apps/*/src/building, its model, data or plans), a canvas texture, city/plan JSON, tools/scripts — or when asked to check, test or QA a 3D model.
---

# Verify a 3D change

The rules a model is built to are in the **build-3d** skill; this one checks the result against them.

A change is **verified** when every affected app is **green** — the automated checks pass, every warning is fixed or explained — **and** you have looked at it from every view in the shot list. Rendering, text and physics bugs are visual: the checker finds candidates, screenshots confirm them. Report what you saw, never what you expect.

## Steps

1. **Scope.** From the diff, list the apps that show the change. A change in `packages/*` reaches every app (`apps/siban`, `apps/gltf-demo`, …); a building plugin only its app. Name the scenes it touches: `explorer` (the building and its surroundings, structure views, tour), `city` (the city map), `interior` (the dollhouse).
2. **Build and test.** From the repo root: `pnpm build`, `pnpm test`, `pnpm typecheck` all pass. (`@ts-nocheck` marks the JS-ported engine files; everything else is strict.)
3. **Run each affected app** (`pnpm --filter @austial/siban dev` → :5178, `@austial/gltf-demo` → :5180).
4. **Automated checks, headless** (Playwright with the cached Chrome; real WebGL):
   ```bash
   node tools/parity/check.mjs http://localhost:5178/      # verify-3d checker on every scene and state
   node tools/parity/tour.mjs  http://localhost:5178/      # whole tour: no camera inside a building
   ```
   `check.mjs` runs the checker twice per state (default, dusk, a home, a floor, lifts, basements, city building and overview, dollhouse), so motion is checked too. Done when every line is `PASS` with no page errors, and each warning is fixed or written down with the screenshot that shows it is fine.
5. **Refactors: prove nothing visible changed.** Serve the code before the change from a worktree (`git worktree add .parity/wt-base <commit>`, link `node_modules`, `vite --port 5179`), then:
   ```bash
   node tools/parity/shoot.mjs   http://localhost:5179/ .parity/baseline
   node tools/parity/shoot.mjs   http://localhost:5178/ .parity/candidate
   node tools/parity/compare.mjs .parity/baseline .parity/candidate 0.05
   ```
   Shots hide moving traffic and lift cars, so identical code compares within ~0.03 %. Done when every shot is `same`, cameras match and no shot newly fails the checker. Look at `candidate/diff/*.png` for anything over.
6. **glTF buildings:** `node tools/parity/gltf-compare.mjs <code app> <gltf app> .parity/gltf` compares the same views (3D canvas only) and what a click selects on a 24 × 14 grid. Done when picks are identical and view differences stay under ~0.2 % (texture filtering).
7. **Shot list, by eye.** For each changed model look at: the default view · a close-up (camera within ~30 m) · top-down · far away (surroundings / city overview) · dusk · a 375 × 812 phone viewport. In the desktop app use the Browser pane (front the tab: a background tab draws no frames); headless, add a shot to `tools/parity/shots.mjs` and read the PNG. Judge each against *What to look for*.
8. **Report** per app and scene: checker result and draw calls, parity numbers, what each shot showed, what you fixed, what is left and why.

## What to look for

- **Rendering**: blank, black or blown-out frames · missing or inside-out faces · z-fighting (flickering stripes where two faces share a plane: offset one by ≥ 2 cm) · shadow acne or detached shadows · textures stretched, missing or upside down · transparent objects sorting wrongly · objects popping in/out with distance.
- **Text** (canvas signs and HTML labels): readable at its viewing distance · not clipped by its texture or the screen edge · not mirrored on a back face · facing the road or viewer it serves · ≥ 4.5:1 contrast on its plate · labels not stacked · hidden behind buildings. The checker's text audit lists every `fillText` that ran past its canvas: shrink the text to fit (as `plateSignTexture` does) rather than widening blindly.
- **Physics / placement**: everything rests on something · nothing buried unless meant to be · nothing passes through anything · believable scale (door 2.1 m, storey 3.0–3.6 m, car 4.4 m, lane 3.5 m) · moving things stay on their path at plausible speeds · gates, ramps and bridges meet what they serve, at its level.
- **Tour and fly-to**: every stop frames its amenity unobstructed, the caption covers nothing important, no flight passes through a building. For a new or moved stop compare with `__check3d.findView(...)`.
- **Camera**: you cannot zoom inside a model, orbit under the ground or zoom out to nothing; the near plane does not slice walls in a close-up.
- **Picking**: hovering and clicking every kind of surface (facade, balcony, podium, roof, floor plate, a glTF `unit:` node, a fallback volume) selects the right floor and home.

## DEV hooks (any app)

| Scene | Open | Hooks |
| --- | --- | --- |
| `explorer` | top of the page | `__xp.setView(id)`, `__xp.selectUnit(id)`, `__xp.selectFloor(f)`, `__xp.setBasements/ setLifts/ setTimeOfDay`, `__xp.startTour()`, `__xp.building`, `__xp._debug.{finish(), pickAt(x, y), OBSTACLES, model}` |
| `city` | scroll to the map (it loads when near) | `__city.goto(preset)`, `__city.presets`, `__city._debug.{camera, controls, finish()}` |
| `interior` | a home's "View … in 3D" button | `__interior.{camera, orbit, render()}` |
| all | — | `await __check3d.run(scene)`, `__check3d.findView(scene, {at, r, face})`, `__check3d.exportGlb({ namedUnitFloors })`, `__check3d.THREE` |

## How the checker decides (packages/city3d/src/dev/check3d.ts)

- **Render**: one 160 × 100 frame off-screen; fails if near one colour, near black or blown out. Warns over 2,500 draw calls.
- **Integrity**: empty or NaN geometry, zero scale, missing materials, textures with no image, visible meshes at opacity 0. Pick-only meshes (material `visible: false`) are skipped.
- **Placement**: an object passes if it touches the ground, has something within 35 cm under it, or touches a neighbour. Mark deliberate floaters `userData.floats = true` and deliberately buried groups `userData.belowGround = true` (on the object or a parent).
- **Motion**: between two runs, anything faster than 45 m/s (`run(scene, { maxSpeed })`) is an error.
- **Camera**: near ≤ 0, far/near over 10⁶, camera under the ground (unless `scene.userData.allowCameraBelow`), unbounded or zero zoom limits, orbit below the horizon.
- **Text**: canvas text past its texture (recorded from page load; reload after a fix, or `__check3d.clearTextIssues()`), HTML labels under 10 px, faint, cut off, low-contrast or overlapping.

A new 3D scene registers itself like the three above: `if (DEV) (window.__check3dTargets ??= new Map()).set('name', () => ({ scene, camera, renderer, controls, labels, groundY, render }))`, and deletes the entry in `dispose()`.
