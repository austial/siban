# @austial/city3d-react

The React views every `@austial/city3d` building shares. Layout and behaviour are the same for every building; the building plugin supplies the values and the app supplies the actions.

```tsx
import { City3DProvider, ExplorerView, CityMapView, DollhouseViewer } from '@austial/city3d-react';
import '@austial/city3d-react/styles.css';

<City3DProvider building={myBuilding} actions={{ openLightbox, openInterior, enquire, chatHref }}>
  <ExplorerView id="explore" cityTargetId="city-map" onReady={({ findIn3D, flyToAmenity }) => …} />
  <CityMapView id="city-map" cityName="GIFT City" presets={…} presetKeys={…} onSite={…} />
  {home && <DollhouseViewer typeId={home.typeId} label={home.id} onClose={…} />}
</City3DProvider>
```

| Export | What it is |
| --- | --- |
| `City3DProvider`, `useCity3D` | the building, its index and the app's actions (`openLightbox`, `openInterior`, `enquire`, `chatHref`); a missing action hides its button |
| `ExplorerView` | the 3D hero: intro, view and feature toolbar, floor rail, legend, keyboard guide, side panel, tour caption |
| `CityMapView` | the city map with presets, labels, day/dusk, keyboard guide and the building card |
| `UnitPanel`, `FloorPanel`, `FloorPlate`, `AmenityPanel` | the side-panel contents |
| `DollhouseViewer` | the full-screen 3D home |
| `Icon` | the line-icon set |

## Theming

Only through tokens: override the `:root` custom properties from `styles.css` (`--bg`, `--surface*`, `--line*`, `--text*`, `--accent*`, `--font`, `--display`, radii) in the app's own stylesheet, loaded after this one. Unit-type colours come from the building's `categories`, the logo and copy from `building.ui`.
