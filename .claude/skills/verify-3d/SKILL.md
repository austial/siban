---
name: verify-3d
description: Verify a 3D model change end to end before calling it done — rendering, text legibility, placement and motion physics, camera limits. Use after creating or changing anything that ends up in a 3D scene — src/scene/*, src/city/*, src/interior/*, a canvas texture, public/data/giftcity.json or plans/*.json, scripts/build_giftcity.py or scripts/trace_plans.py — or when asked to check, test or QA a 3D model.
---

# Verify a 3D change

The rules a model is built to are in the **build-3d** skill; this one checks the result against them.

A change is **verified** when every affected scene is **green** (the automated checker reports `PASS`, and every warning is fixed or explained) **and** you have looked at it from every view in the shot list. Rendering, text and physics bugs here are visual: the checker finds candidates, your screenshots confirm them. Report what you saw, never what you expect.

## Steps

1. **Scope.** From the diff, list every changed model and which scenes show it (see *Scenes* below): a `campus.ts` change shows in `explorer` and `city`; a `planModel.ts` change in `interior` and in `explorer` (the in-place dollhouse); `surroundings.ts` in both `explorer` and `city`. Done when each changed model maps to at least one scene and one close-up view.
2. **Build.** `npm run build` succeeds, and `npx tsc --noEmit -p tsconfig.json` shows no errors in the files you touched (the big ported engine files carry old loose-typing errors; judge only your lines).
3. **Open each scene** in its own Browser tab on the dev server (`siban-dev` in `.claude/launch.json`, port 5178), **fronted** (`tabs_select`), viewport 1440×900. A background tab composites no frames: screenshots time out and the animation loop stalls.
4. **Run the checker** in that tab, twice about 2 s apart (the second run compares positions to catch moving objects that teleport or go too fast):
   ```js
   await __check3d.run('explorer')   // or 'city' / 'interior'; __check3d.targets() lists open ones
   ```
   Repeat after switching to each state your change touches (dusk, basements, lifts, a selected home, a penthouse level). Done when every run is `PASS` and each warning is either fixed or written down with the screenshot that shows it is fine.
5. **Shot list.** For each changed model take, and actually look at: the default view · a close-up (camera within ~30 m) · top-down · far away (overview / surroundings) · dusk · a 375×812 phone viewport. Judge each shot against *What to look for*. Done when every changed model appears in every shot type.
6. **Console.** `read_console_messages` with `onlyErrors: true` is empty after a fresh load (HMR "useUI outside provider" errors are reload artefacts: reload and check again).
7. **Report** per scene: checker result and stats (draw calls, triangles), what each shot showed, anything fixed, anything left with its reason. Reset the viewport (`resize_window` preset `desktop`) and close your tabs.

## What to look for

- **Rendering**: blank, black or blown-out frames · missing or inside-out faces (holes you can see through) · z-fighting (flickering stripes where two faces share a plane: offset one by ≥ 2 cm) · shadow acne or detached shadows · textures stretched, missing or upside down · transparent objects sorting wrongly · objects popping in/out with distance (far plane, fog).
- **Text** (canvas signs and HTML labels): readable at the distance it is meant to be read · not clipped by its texture or the screen edge · not mirrored on the back face · facing the road or viewer it serves · enough contrast against its plate (≥ 4.5:1) · labels not stacked on top of each other · labels hidden when their object is behind a building. The checker's text audit lists every `fillText` that ran past its canvas: fit the text (shrink loop with `measureText`, as `plateSignTexture` does) instead of widening blindly.
- **Physics / placement**: everything rests on something (ground, slab, wall, pier) · nothing is buried unless it is meant to be (basements) · no object passes through another (furniture through walls, cars through buildings, bridges through towers) · scale is believable (doors ≈ 2.1 m, floors 3.0–3.6 m, cars ≈ 4.5 m, road lanes ≈ 3.5 m) · moving things stay on their path (cars on roads and on the left, lift cars inside their shafts, tour camera clear of geometry) at plausible speeds · gates, ramps and bridges meet the road or deck they serve, at its level.
- **Tour and fly-to**: run the whole tour (**Take the tour**) and watch every stop: the amenity is in frame and unobstructed, the caption covers nothing important, and no flight passes through a building. For a new or moved stop, compare its view with `__check3d.findView(...)`.
- **Camera**: you cannot zoom inside a model, orbit under the ground or zoom out to nothing; the near plane does not slice nearby walls in a close-up.

## Scenes

| Target | How to open | Useful hooks (DEV) |
| --- | --- | --- |
| `explorer` | top of the page | `__xp.setView('home'│'north'│'east'│'south'│'west'│'top'│'context')`, `__xp.selectUnit('C-1204')`, `__xp.selectFloor(12)`, `__xp.setBasements(true)`, `__xp.setLifts(true)`, `__xp.setTimeOfDay('dusk')`, `__xp._debug.finish()` (skip the fly animation and draw) |
| `city` | scroll to `#giftcity-map` (it loads when in view) | `__city.goto('siban'│'overview'│'tapas'│'cbd'│'river'│'eastgate')`, `__city._debug.{camera,controls,finish}` to place the camera anywhere |
| `interior` | a home's "View … in 3D" button (e.g. select a unit in the explorer, then click it) | `__interior.{camera, orbit, render}` |

Placing the camera by hand: `const {camera, controls, finish} = __city._debug; controls.target.set(x, y, z); camera.position.set(...); controls.update(); finish()`.

## How the checker decides (src/dev/check3d.ts)

- **Render**: draws one 160×100 frame off-screen; fails if it is near one colour, near black or blown out. Warns over 2,500 draw calls.
- **Integrity**: empty or NaN geometry, zero scale, missing materials, textures with no image, visible meshes at opacity 0.
- **Placement**: an object passes if it touches the ground, has something within 35 cm under it, or touches a neighbour (a sign on a wall). Mark intentional floaters with `userData.floats = true` (light beams, markers) and intentionally buried groups with `userData.belowGround = true` (basements) — on the object or any parent. Warnings list up to 12 offenders with position and size: look at each one.
- **Motion**: between two runs, anything moving faster than 45 m/s (override: `run('city', { maxSpeed: 60 })`) is an error.
- **Camera**: near ≤ 0, far/near over 10⁶, camera under the ground, unbounded or zero zoom limits, orbit below the horizon.
- **Text**: canvas text running past its texture (recorded as it is drawn, from page load: reload to re-test after a fix, or `__check3d.clearTextIssues()`), HTML labels under 10 px, faint, cut off, low-contrast or overlapping.

A new 3D scene registers itself the same way the three above do: `if (import.meta.env.DEV) (window.__check3dTargets ??= new Map()).set('name', () => ({ scene, camera, renderer, controls, labels, groundY, render }))`, and deletes the entry in `dispose()`.
