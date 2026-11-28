import { CityMapView } from '@austial/city3d-react';
import { CITY_PRESETS, CITY_PRESET_KEYS } from '../data/cityPresets';

const CITY_KEYS: [string, string][] = [
  ['Space (tap)', 'Jump between Siban and the whole city'],
  ['Space (hold) + drag', 'Pan the map'],
  ['W A S D / ← ↑ → ↓', 'Move around'],
  ['Q / E', 'Rotate left / right'],
  ['R / F', 'Tilt up / down'],
  ['Z / X  or  + / −', 'Zoom in / out'],
  ['Shift', 'Move faster'],
  ['1 – 5, 0', 'Siban · Tapas Udhyan · CBD · Riverfront · East Gate · Whole city'],
  ['Enter', 'Open Siban in 3D (when focused on Siban)'],
  ['L / N', 'Labels on/off · Day / dusk'],
  ['H or ?', 'Show / hide this guide'],
  ['Esc', 'Release the keyboard'],
];

/** The GIFT City section: Siban's heading, then the shared city map. */
export default function CityMapSection() {
  return (
    <section className="section citymap" id="giftcity" aria-label="3D map of GIFT City">
      <div className="wrap citymap-head">
        <div>
          <p className="eyebrow">The Giftverse in 3D</p>
          <h2>Siban, exactly where it stands in GIFT City</h2>
          <p className="sub">The whole of GIFT City in 3D: real streets, the Sabarmati riverfront, the metro and the business district, with Siban on its plot on Shram Marg near the East Gate. Click the map, then use your keyboard. Tap <kbd>Space</kbd> to jump between Siban and the whole city.</p>
        </div>
      </div>

      <CityMapView
        id="giftcity-map"
        cityName="GIFT City"
        presets={CITY_PRESETS}
        presetKeys={CITY_PRESET_KEYS}
        keys={CITY_KEYS}
        onSite={() => document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })}
      />
    </section>
  );
}
