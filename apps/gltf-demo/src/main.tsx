import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { City3DProvider, ExplorerView, CityMapView, DollhouseViewer, type City3DActions } from '@austial/city3d-react';
import '@austial/city3d-react/styles.css';
import { SIBAN_GLTF } from './building';

function App() {
  const [home, setHome] = useState<{ typeId: string; label?: string } | null>(null);
  const actions = useMemo<City3DActions>(() => ({ openInterior: (typeId, label) => setHome({ typeId, label }) }), []);
  return (
    <City3DProvider building={SIBAN_GLTF} actions={actions}>
      <ExplorerView id="explore" cityTargetId="city-map" />
      <section style={{ padding: '48px 0' }}>
        <CityMapView id="city-map" cityName="GIFT City" presets={{ overview: { label: 'Whole city', target: { xyz: [-1000, 0, 120] }, offset: [-300, 2500, 2700] } }} presetKeys={{ Digit1: SIBAN_GLTF.id, Digit0: 'overview' }} />
      </section>
      {home && <DollhouseViewer typeId={home.typeId} label={home.label} onClose={() => setHome(null)} />}
    </City3DProvider>
  );
}

async function start() {
  if (import.meta.env.DEV) {
    const c = await import('@austial/city3d/dev');
    c.installTextAudit();
    c.exposeCheck3d();
  }
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
}
start();
