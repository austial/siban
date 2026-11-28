import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@austial/city3d-react/styles.css';
import './styles.css';
import 'leaflet/dist/leaflet.css';
import App from './App';

async function start() {
  // DEV only: 3D checks for the verify-3d skill (window.__check3d). The text audit must be
  // in place before any sign texture is drawn, so it loads before the app renders.
  if (import.meta.env.DEV) {
    const c = await import('@austial/city3d/dev');
    c.installTextAudit();
    c.exposeCheck3d();
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
start();
