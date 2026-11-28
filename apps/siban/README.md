# Siban — 3D project website (React + TypeScript)

A brand-showcase website for **Siban, DTA-GIFT City** (GujRERA MAA14625). Its centrepiece is an interactive 3D model of the whole campus: buyers orbit, pan and zoom, and click any home, floor or amenity. Every home also opens a **3D dollhouse model** of its interior, built to scale from its brochure plan.

Built with **React 19 + TypeScript + Vite + Three.js**. No backend — enquiries open WhatsApp (or the visitor's email app) addressed to Siban.

## Run

```bash
pnpm install                       # at the repo root
pnpm --filter @austial/siban dev   # http://localhost:5178
pnpm --filter @austial/siban build # obfuscated static site in apps/siban/dist/
pnpm --filter @austial/siban test  # the Siban plugin against the original layout
```

## Obfuscation

`vite.config.ts` runs `rollup-plugin-obfuscator` over **our code only**: `src/**` of this app and of the workspace packages it uses (consumed from source) on `build`. Vendor libraries (Three.js, React, Leaflet) are left minified-but-readable so the 3D scene stays fast. The app bundle ships with ~9,500 mangled identifiers, string-array encryption, control-flow flattening, dead-code injection and neutered `console`.

**Important, stated plainly:** client-side code can never be made *truly* unrecoverable — it must run in the browser, so a determined person can always observe it. This configuration raises the bar a long way (the code is unreadable and the brand/strings are encrypted) but is not absolute. Two options are intentionally **off** because they fight our minifier and hurt real visitors:

- `selfDefending` — its integrity check turns into an infinite loop when a minifier runs after the obfuscator (our pipeline), freezing the page.
- `debugProtection` — the anti-devtools trap can periodically jank the page.

Both can be re-enabled in `vite.config.ts` if you drop the post-obfuscation minify step (`build.minify: false`) — at the cost of a much larger bundle.

## Structure

| Path | What it holds |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | React entry and section composition (the 3D sections are `@austial/city3d-react` views inside `City3DProvider`, set up in `src/ui/ui.tsx`) |
| `src/components/*` | Header, ExplorerSection (the 3D hero), About, Residences, Amenities, Gallery, Location, Team, Contact, Footer, panels, modals, EnquiryForm, **InteriorViewer** |
| `src/ui/*` | Global modal/lightbox/interior/enquiry context, enquiry + formatting helpers |
| `src/data/*.ts` | Typed project facts, the 36 unit types (areas + room schedules), the building layout (blocks A–E, ~1,648 generated homes), the Sibanverse amenities, shared types |
| `src/building/siban.ts` | **The Siban building plugin** (`@austial/city3d` `Building`): floors, homes, amenities, tour, views, copy and Siban's picking rules; exported as `@austial/siban/building` |
| `src/building/cityModel.ts` | Siban's low-detail model for the GIFT City map |
| `src/scene/campus.ts` | The detailed procedural model for the explorer (`createModel`) |
| `src/data/cityPresets.ts` | GIFT City map camera presets |
| 3D engine and shared views | `packages/city3d` and `packages/city3d-react` (see their READMEs): explorer, city map, dollhouse, panels, zoom, flights, checker |
| `public/img/*` | Logos, brochure plans, floor plans, renders |
| `public/brochures` | The three PDF brochures (downloads behind the enquiry form) |

## Home types and positions

Each home's type comes from the key plan on its type sheet (`public/img/units`, top right), and its position from the party walls on the typical floor plan (`public/img/plans/typical.webp`). Both are set in `SLOTS` in `src/data/layout.ts`. The type sheets are drawn north-up, and many homes are the drawing reflected:

- `mirror: true`: the home is its type sheet mirrored. For example, E-x01 and E-x14 are both Studio Type 4, back to back, so E-x14 is mirrored. A home reflected across its block's centre line or across the corridor has the opposite flag. Block A is Block E reflected north–south, so each A home has the opposite flag to its E counterpart.
- `entry`: the way the front door faces when it is not the corridor side. Corner homes open off the end of the corridor (the 2 BHK Type 1 corners of E and A, and the 2.5 BHK Type 1 corners of C).
- `span`: the home's extent across the block, for corners that take half its depth.

Each flag was checked by overlaying the traced walls on the typical floor plan, as drawn and mirrored. The explorer mirrors the 3D home; the floor-plan image in the side panel stays as printed.

Approximate or not modelled:

- Penthouses (floors 34–35) have their own table, `PH_SLOTS`: 34 duplexes numbered 3401–3408 per block, with types and positions from the key plan on each penthouse sheet. Their mirror flags follow the typical home each duplex sits above and the blocks' symmetry; they are not individually checked against the walls.
- Studio Type 4 comes in two balcony variants. The drawn plan (small balcony) is used everywhere except E-201 and E-214, which use `studio-4-nb` (the same plan without the balcony; its built-up area is derived as 34.52 less the 1.69 m² balcony). The sheet's note says "A-201, 214", but the type exists only in Block E, so that is read as a typo.

## The per-home 3D dollhouse

Each home's 3D model is **traced from its brochure plan drawing**, so room sizes and positions match the plan:

- `tools/scripts/trace_plans.py` reads `public/img/units/<type>.webp` and writes `public/data/plans/<type>.json` (walls, windows, entrance, balcony rails, floor patches and furniture footprints, in metres). The drawing's scale is fitted so bedrooms, toilets and balconies match the sizes in its legend, within a window set by the built-up area. Service shafts and voids (boxes crossed by an X along their own diagonals, including "terrace below") and the lift core drawn beside 2 BHK Type 5 are left out. Beds are found from the pillows drawn in them, which also sets the headboard end; a bed-sized box with no pillows is treated as a shaft. Duplex penthouses get both levels, aligned on each other.
- The dollhouse (`packages/city3d/src/dollhouse/`) builds each home from that JSON: the plan drawing is laid on the floor, walls rise where the drawing has them (with a dark cut line on top), windows get sill, glass and head, balconies get glass rails, and furniture blocks sit where the drawing shows them (beds, wardrobes, sofas, counters, tables, sanitaryware). Furniture types and heights are inferred from size and room, so they are indicative.
- Standard balconies sit **inside** the building line; the extended balconies (on the odd floors listed in the brochure) **hang** outside it. This follows the drawings and also drives the tower model in `campus.ts`.
- Penthouses show both levels side by side (stacked on portrait phones), or one level at a time.
- Washrooms are detailed from the plan: wall-hung WC with concealed cistern and flush plate, vanity with stone top, vessel basin, mixer and mirror, wall and floor tiles, and a walk-in shower (rain head, glass screen, drain) at the free end of each toilet. Fixture types come from their size in the drawing.
- Lift shafts drawn beside a home (2 BHK Type 5) are shown apart from it: concrete shaft walls, an amber shaft and a striped LIFT car.
- The model builder (`packages/city3d/src/dollhouse/planModel.ts`) is shared by the dollhouse viewer and the building explorer.

Re-run after changing a plan image (needs Pillow, numpy and scipy):

```bash
python3 tools/scripts/trace_plans.py                 # all types
python3 tools/scripts/trace_plans.py --debug /tmp/dbg 1bhk-t1   # with overlay images to check the trace
```

## GIFT City 3D map

`createCityMap` (`packages/city3d/src/cityMap.ts`) + `CityMapView`, wrapped by `src/components/CityMapSection.tsx`, render the whole of GIFT City in 3D with Siban on its actual plot, which is the construction site on the north side of **Shram Marg**, east of Tapas Udhyan and Sobha Elysia, before the East Gate. That matches the brochure location map.

- **Data:** `public/data/giftcity.json` (~210 KB) is generated by `python3 tools/scripts/build_giftcity.py`. It pulls real building footprints, roads, the Sabarmati, parks and the metro line from **OpenStreetMap** (© OpenStreetMap contributors, ODbL; the attribution is shown on the map and must stay). Re-run it to refresh the data.
- **Landmark pins:** Sobha Elysia is shown as a pin and label only (`LANDMARK_ONLY` in the script), not as a building.
- **Gates:** East Gate, West Gate, South Gate and Custom Gate 2 (`GATES` in the script). The brochure gives a rough position; each gate is then snapped onto its real road and spans it, across both carriageways where the road is dual. The East Gate is on Shram Marg 45 m inside the NH 48 junction (the "GIFT East Gate" bus stop on the road from Nana Chiloda), and Custom Gate 2 is the OSM gate on GIFT City Road. The others are on the nearest main road clear of junctions, so they are approximate. Gate labels show at any distance in the city map and in the Siban explorer. `python3 tools/scripts/build_giftcity.py --gates-only` re-places the gates without downloading the map again.
- **Named buildings:** OSM names (GIFT One/Two, WTC towers, Hiranandani, Brigade, Savvy Pragya…) plus 25 landmarks from the brochure map (IFSCA, Infosys, Lilavati Hospital, Sobha Elysia, Shilp, Savvy Marina…). The brochure ones are **placeholder buildings at approximate positions**, mapped from the brochure with an affine fit (typically 25–125 m off). Heights without OSM data are estimates. These are marked with ≈ on the map.
- **Keyboard** (click the map first): tap **Space** to jump between Siban and the whole city, or hold **Space** and drag to pan. **WASD**/arrows move, **Q/E** rotate, **R/F** tilt, **Z/X** or **+/−** zoom, **Shift** goes faster. **1–5, 0** jump to Siban, Tapas Udhyan, the CBD, the riverfront, the East Gate and the whole city. **L** toggles labels, **N** switches day/dusk, **H** opens the guide, **Enter** opens Siban in 3D and **Esc** releases the keyboard.
- **Shared modules:** `surroundings.ts` (real streets, buildings, river, metro, street trees, traffic, labels) and `keyboardNav.ts` (keyboard controls) in `packages/city3d/src` are used by both the city map and the explorer.

### Siban explorer: surroundings and keyboard

The building now sits in its **real neighbourhood**, loaded from the same map data and rotated onto the plan: the Shram Marg boulevard along the south side, Sobha Elysia, Sobha Dream Heritage and Reva nearby, the Community Centre and East Gate to the east, and Tapas Udhyan and the CBD skyline in the distance. Cars drive (on the left) along the real roads. The plot uses the OpenStreetMap outline (≈ 86 × 131 m), with the internal 18 m driveway from the site plan.

**Structural views.** Selecting a home hides the finished building and shows its structure (ghost massing, floor plates, faint lift shafts) with that home's dollhouse model sitting on its real floor, turned so its entrance faces the corridor. The floor plate stays clickable, so you can hop to another home on the same floor. **⇅ Lifts** (or **K**) shows only the lift cores, B4 to the roof, with moving cars (fire lifts in red); **B1–B4** shows the basements. Lift positions are traced from the typical floor plan (`LIFTS` in `campus.ts`) and are approximate. The separate full-screen dollhouse (**View … in 3D**) is unchanged.

**Tour** (`TOUR` and each amenity's `view` in `src/data/verses.ts`): one loop round the site through all ten amenities. Each stop's camera angle came from a visibility search over the real model, so the amenity isn't hidden behind a tower, a tree or glass. Flights between stops follow a route planned around the towers and podium (`packages/city3d/src/flightPath.ts`, A* on a 6 m grid, smoothed), and longer flights take longer. At each stop the camera slowly circles the amenity for 4.6 s, and the caption sits bottom-left so the centre of the frame stays clear. If you move an amenity, re-run the verify-3d skill and check its stop.

**Zoom** (all three 3D views, `packages/city3d/src/surfaceZoom.ts`): scrolling, pinching and Z / X zoom toward the surface under the pointer (or the centre of the screen for the keyboard) and glide to a stop. The limits are measured from that surface: 1.2 m to 2.4 km in the explorer, 8 m to 6.5 km in the city map, and 1 m out to four times the fitted view in the dollhouse. Before this, OrbitControls measured zoom from an orbit point it placed in front of the camera, so zoom stopped short of what you were pointing at.

Keyboard (click the model first): tap **Space** to switch between the building and its surroundings, or hold **Space** and drag to pan. **WASD**/arrows move, **Q/E** rotate, **R/F** tilt, **Z/X** zoom, **Shift** goes faster. **Page Up/Down** (or **] / [**) step one floor up or down, **Enter** opens the selected home in 3D and **Backspace** closes the panel. **1–6, 0** pick the Default, N, E, S, W, Top and Surroundings views. **T** starts the tour, **N** switches day/dusk, **B** shows the basements, **K** the lift cores, **L** toggles the amenity hotspots, **C** toggles the neighbourhood labels, **H** opens the guide and **Esc** releases the keyboard.

- Keep imports of the city module **static**: the obfuscator rewrites string literals, which breaks dynamic `import()` paths in the production build.

### Building exterior (from the brochure plans and renders)

- **Entrances** (ground plan): the five double-height block lobbies on the east driveway at the plan positions, each with a glazed lobby, a lit timber panel with the block letter, a travertine portal, a canopy and planters (brochure lobby render). The 5 m basement exit and entry ramps and the site ENTRY / EXIT gates with a security cabin are at their plan positions too.
- **Retail**: the west retail plaza is a recessed arcade; shops wrap the north, west and south faces with a grey fascia and travertine piers. **Shop names follow the brochure's retail renders (artist's impressions: Apple, Zara, McCafé, Lacoste, Pizza Hut, Adidas, Nescafé, …); the rest are shop types. Actual tenants are not confirmed** — change `SHOPS` in `campus.ts` when leasing is known.
- **Refuge floors**: open planted refuge skywalks with steel trusses between the spine and Blocks E and A (east side), refuge bays at the block ends and the mid-spine refuge skywalk, per the refuge plans (8, 13, 18, 28, 33; skywalks also on skip floor 23).
- **Crown**: copper vertical fins from above the 28th-floor refuge band (floors 29–35), as in the renders; roof gardens with pergolas and the wordmark on the lift machine rooms (aerial render).
- **Photos**: every amenity universe has a gallery of brochure renders (`gallery` in `verses.ts`), shown in the 3D panel and on the amenity cards; extra renders live in `public/img/gallery/`.

## Checking 3D changes

New 3D work follows the **build-3d** skill (`.claude/skills/build-3d/SKILL.md`): the placement, sign, camera, motion and performance rules behind every fix so far. `__check3d.findView(...)` finds the best camera angle for a tour stop or fly-to. Every change to a 3D model goes through the **verify-3d** skill (`.claude/skills/verify-3d/SKILL.md`). Claude Code runs it after editing anything that ends up in a 3D scene, and you can also start it yourself by asking Claude to verify the 3D. It builds the site and runs the automated checker in each affected scene, then works through a fixed shot list (close-up, top-down, far, dusk, phone), checking rendering, text legibility, placement and motion physics, and camera limits.

The checker is `@austial/city3d/dev` (`packages/city3d/src/dev/check3d.ts`), loaded in development only (the production build leaves it out). On the dev server, open a scene and run `await __check3d.run('explorer')` (or `'city'` / `'interior'`) in the browser console. It checks:
- **Rendering:** blank, black or blown-out frames.
- **Geometry and materials:** broken geometry or materials.
- **Placement:** anything floating or buried.
- **Motion:** cars or lifts that teleport or move too fast.
- **Camera:** zoom and orbit limits.
- **Text:** sign text that runs off its texture, and HTML labels that are too small, faint, cut off, low in contrast or overlapping.

Mark deliberate exceptions on the object or a parent: `userData.floats` for things meant to hang (light beams, lift cars) and `userData.belowGround` for things meant to be underground (basements).

## Verify before launch

- **Unit position → type mapping** (`SLOTS` in `src/data/layout.ts`) is traced from the brochure key plans — check against the master unit sheet. Same for penthouse types per position.
- **Availability**: every home shows *Available*; set `status` per unit when inventory is ready.
- **Home count** comes out ~1,648 vs the "~1,600" on siban.co.in. On refuge floors (8, 13, 18, 28, 33) the homes E-12, A-03, D-07, C-10 and B-02 are replaced by refuge areas, as in the refuge plans (`REFUGE_EXCLUDE` in `layout.ts`).
- **Map pin and distances** (`src/components/Location.tsx`) are approximate.
- **Exterior 3D model** is procedural (from 2D plans), close to the renders but stylised; an architect glTF can replace the procedural towers in `buildCampus()` while keeping the block rectangles for picking. The building (≈ 140 m long) slightly overruns the OSM plot outline (≈ 131 m) at the north and south ends.
- **Fonts**: Cormorant Garamond (display) and Inter (UI) stand in for the brand's Zolina / Scandia; Poppins is still loaded because the 3D shop and plate signs are drawn with it.

## Website UI

Dark, gradient-free theme in `src/styles.css`: tokens on `:root` (layered surfaces, hairline borders, one copper accent `--accent` taken from the crown). Icons are one SVG line set in `src/components/Icon.tsx`. Dialogs move focus in, keep Tab inside and return focus on close; the lightbox steps through a set with ← / →; the header highlights the section in view; motion is turned off under `prefers-reduced-motion`.
- Four files ported from plain JS are typed loosely and carry `@ts-nocheck`: `campus.ts` and `data/layout.ts` here, `explorer.ts` and `textures.ts` in `packages/city3d` (their public signatures are typed). `pnpm typecheck` is strict for everything else.
