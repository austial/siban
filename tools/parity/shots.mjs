// Fixed camera views of a building site, used to prove a refactor changed nothing visible.
// Each shot: a name, a scene to check with __check3d, and page steps run in the browser.
// The page must be a dev build (window.__xp / __city / __check3d hooks).
export const SHOTS = [
  { name: 'explorer-home', scene: 'explorer', run: async () => { __xp.setView('home'); } },
  { name: 'explorer-top', scene: 'explorer', run: async () => { __xp.setView('top'); } },
  { name: 'explorer-context', scene: 'explorer', run: async () => { __xp.setView('context'); } },
  { name: 'explorer-dusk', scene: 'explorer', run: async () => { __xp.setTimeOfDay('dusk'); __xp.setView('home'); } },
  { name: 'explorer-unit', scene: 'explorer', run: async () => { __xp.selectUnit('C-1204', { fly: true }); } },
  { name: 'explorer-floor', scene: 'explorer', run: async () => { __xp.selectFloor(12, { fly: true }); } },
  { name: 'explorer-lifts', scene: 'explorer', run: async () => { __xp.setLifts(true); __xp.setView('home'); } },
  { name: 'explorer-basements', scene: 'explorer', run: async () => { __xp.setBasements(true); } },
  { name: 'tour-clubverse', scene: 'explorer', run: async () => { __xp.flyToVerse('clubverse'); } },
  { name: 'tour-techverse', scene: 'explorer', run: async () => { __xp.flyToVerse('techverse'); } },
  { name: 'tour-skyverse', scene: 'explorer', run: async () => { __xp.flyToVerse('skyverse'); } },
  { name: 'city-siban', scene: 'city', city: true, run: async () => { __city.goto('siban'); } },
  { name: 'city-overview', scene: 'city', city: true, run: async () => { __city.goto('overview'); } },
  { name: 'city-eastgate', scene: 'city', city: true, run: async () => { __city.goto('eastgate'); } },
  { name: 'interior-2bhk', scene: 'interior', interior: 'C-1204' },
];
