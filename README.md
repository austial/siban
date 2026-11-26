# Siban — 3D project website

A brand-showcase website for **Siban, DTA-GIFT City** (GujRERA MAA14625). Its centrepiece is an interactive 3D model of the whole campus. Buyers can orbit, pan and zoom with a mouse or touch, and click any home, floor or amenity to see plans, areas and enquiry options.

Built with **Vite + Three.js**, with no backend. Enquiries open WhatsApp (or the visitor's email app) addressed to Siban.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## What's inside

| Path | What it holds |
| --- | --- |
| `src/data/project.js` | Contacts, RERA number, address, stats, team, specs, brochures, disclaimer |
| `src/data/unitTypes.js` | All 36 unit types (Studio → 4 BHK duplex penthouse), with BUP / RERA areas and room sizes from the brochures |
| `src/data/layout.js` | Building geometry traced from the brochure plans: blocks A–E, floor heights, refuge, skip and extended-balcony floors, unit slots per block, and generation of ~1,690 homes |
| `src/data/verses.js` | The Sibanverse amenity chapters, their 3D hotspots and the guided tour order |
| `src/scene/campus.js` | The procedural 3D campus: towers, crown, balconies, podium club deck, pool, lawn, cooling towers, sky bridges, roads, trees, cars and basements |
| `src/scene/explorer.js` | Renderer, camera controls, picking, highlights, fly-to, tour, day/dusk and basement cut-away |
| `src/main.js`, `src/ui/enquiry.js` | Page sections, panels, floor-plate SVG, enquiry form, map |
| `public/img/units`, `public/img/plans`, `public/img/renders` | Plan sheets, floor plans and renders exported from the brochures |
| `public/brochures` | The three PDF brochures, served as downloads behind the enquiry form |

## Things to verify before launch

- **Unit position → type mapping** in `SLOTS` (`src/data/layout.js`) was read off the brochure key plans and is indicative. Check it against the master unit sheet. The same applies to the penthouse type per position.
- **Availability**: every home shows *Available*. Set `status` per unit (or load it from a sheet or API) when inventory is ready.
- **Map pin and distances** (`SITE_PIN`, `CONNECT` in `src/main.js`) are approximate.
- **3D model** is procedural, built from 2D plans. To use an architect's glTF model, load it in `buildCampus()` in place of the procedural towers. Keep the block rectangles in `layout.js` so picking keeps working.
- **Fonts**: Inter + Poppins stand in for the brand's Zolina / Scandia. Swap them in `index.html` and `src/styles.css` if licensed font files are available.
