import type { CityPresetDef } from '@austial/city3d';

// GIFT City map camera presets (the Siban preset comes from the building itself).
export const CITY_PRESETS: Record<string, CityPresetDef> = {
  tapas: { label: 'Tapas Udhyan', target: { label: 'Tapas Udhyan' }, fallback: [-700, 0, 120], offset: [380, 420, 560] },
  cbd: { label: 'GIFT One · CBD', target: { building: 'GIFT One' }, fallback: [-1800, 0, -200], offset: [-380, 360, 520] },
  river: { label: 'Riverfront', target: { label: 'Sabarmati River' }, fallback: [-2800, 0, 800], offset: [900, 650, 600] },
  eastgate: { label: 'East Gate', target: { gate: 'East Gate' }, fallback: [300, 0, 150], offset: [-260, 190, 300] },
  overview: { label: 'Whole city', target: { xyz: [-1000, 0, 120] }, offset: [-300, 2500, 2700] },
};
export const CITY_PRESET_KEYS: Record<string, string> = { Digit1: 'siban', Digit2: 'tapas', Digit3: 'cbd', Digit4: 'river', Digit5: 'eastgate', Digit0: 'overview' };
