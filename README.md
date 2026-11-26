# Siban — 3D project website (React + TypeScript)

A brand-showcase website for **Siban, DTA-GIFT City** (GujRERA MAA14625). Its centrepiece is an interactive 3D model of the whole campus: buyers orbit, pan and zoom, and click any home, floor or amenity. Every home also opens a **furnished 3D walk-through** of its interior.

Built with **React 19 + TypeScript + Vite + Three.js**. No backend — enquiries open WhatsApp (or the visitor's email app) addressed to Siban.

## Run

```bash
npm install
npm run dev       # http://localhost:5178
npm run build     # obfuscated static site in dist/
npm run preview   # serve the built site
```

## Obfuscation

`vite.config.ts` runs `rollup-plugin-obfuscator` over **our application code only** (`src/**`) on `build`. Vendor libraries (Three.js, React, Leaflet) are left minified-but-readable so the 3D scene stays fast. The app bundle ships with ~9,500 mangled identifiers, string-array encryption, control-flow flattening, dead-code injection and neutered `console`.

**Important, stated plainly:** client-side code can never be made *truly* unrecoverable — it must run in the browser, so a determined person can always observe it. This configuration raises the bar a long way (the code is unreadable and the brand/strings are encrypted) but is not absolute. Two options are intentionally **off** because they fight our minifier and hurt real visitors:

- `selfDefending` — its integrity check turns into an infinite loop when a minifier runs after the obfuscator (our pipeline), freezing the page.
- `debugProtection` — the anti-devtools trap can periodically jank the page.

Both can be re-enabled in `vite.config.ts` if you drop the post-obfuscation minify step (`build.minify: false`) — at the cost of a much larger bundle.

## Structure

| Path | What it holds |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | React entry and section composition |
| `src/components/*` | Header, ExplorerSection (the 3D hero), About, Residences, Amenities, Gallery, Location, Team, Contact, Footer, panels, modals, EnquiryForm, **InteriorViewer** |
| `src/ui/*` | Global modal/lightbox/interior/enquiry context, enquiry + formatting helpers |
| `src/data/*.ts` | Typed project facts, the 36 unit types (areas + room schedules), the building layout (blocks A–E, ~1,690 generated homes), the Sibanverse amenities, shared types |
| `src/scene/*.ts` | Procedural 3D campus (`campus.ts`), explorer/camera/picking (`explorer.ts`), canvas textures (`textures.ts`) |
| `src/interior/interior.ts` | Furnished interior engine — builds a walkable home per unit from its room schedule |
| `public/img/*` | Logos, brochure plans, floor plans, renders |
| `public/brochures` | The three PDF brochures (downloads behind the enquiry form) |

## The per-apartment 3D walk-through

`src/interior/interior.ts` turns a unit's **room schedule** (room names + dimensions from the brochure) into a furnished, walkable interior: an open living/dining/kitchen zone at the front, bedrooms and baths off it, a balcony on the exterior, with type-appropriate furniture, windows, doorways, ceiling lights and soft shadows. Two modes: first-person **Walk** (drag to look, W A S D / arrows, mobile joystick, wall collision) and **Dollhouse** orbit. It is an **indicative furnished layout**, not the exact plan arrangement — the precise room polygons aren't recoverable from the 2D plans, so this is a plausible reconstruction from the schedule.

## Verify before launch

- **Unit position → type mapping** (`SLOTS` in `src/data/layout.ts`) is traced from the brochure key plans — check against the master unit sheet. Same for penthouse types per position.
- **Availability**: every home shows *Available*; set `status` per unit when inventory is ready.
- **Home count** comes out ~1,690 vs the "~1,600" on siban.co.in.
- **Map pin and distances** (`src/components/Location.tsx`) are approximate.
- **Exterior 3D model** is procedural (from 2D plans), close to the renders but stylised; an architect glTF can replace the procedural towers in `buildCampus()` while keeping the block rectangles for picking.
- **Fonts** Inter + Poppins stand in for the brand's Zolina / Scandia.
- The two large ported engine files (`campus.ts`, `explorer.ts`) are typed loosely (from the original JS); `npm run build` compiles via oxc without a strict `tsc` gate.
