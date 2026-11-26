import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { EnquiryContext } from './enquiry';
import EnquiryForm from '../components/EnquiryForm';
import UnitTypeModal from '../components/UnitTypeModal';
import InteriorViewer from '../components/InteriorViewer';

interface Lightbox { src: string; cap: string }
interface InteriorTarget { typeId: string; label?: string }

interface UIApi {
  openEnquiry: (ctx?: EnquiryContext) => void;
  openLightbox: (src: string, cap?: string) => void;
  openInterior: (typeId: string, label?: string) => void;
  openTypeModal: (typeId: string) => void;
  findIn3D: (typeId: string) => void;
  flyVerse: (id: string) => void;
  registerExplorer: (api: { findIn3D: (typeId: string) => void; flyVerse: (id: string) => void }) => void;
}

const Ctx = createContext<UIApi | null>(null);
export const useUI = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUI outside provider');
  return v;
};

export function UIProvider({ children }: { children: ReactNode }) {
  const [enquiry, setEnquiry] = useState<EnquiryContext | null>(null);
  const [lightbox, setLightbox] = useState<Lightbox | null>(null);
  const [interior, setInterior] = useState<InteriorTarget | null>(null);
  const [typeModal, setTypeModal] = useState<string | null>(null);
  const find3dRef = useRef<(typeId: string) => void>(() => {});
  const flyVerseRef = useRef<(id: string) => void>(() => {});

  const anyModal = !!(enquiry || typeModal);
  useEffect(() => {
    document.body.classList.toggle('no-scroll', anyModal || !!interior);
  }, [anyModal, interior]);

  const closeTop = useCallback(() => {
    if (interior) return setInterior(null);
    if (lightbox) return setLightbox(null);
    if (enquiry) return setEnquiry(null);
    if (typeModal) return setTypeModal(null);
  }, [interior, lightbox, enquiry, typeModal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeTop(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeTop]);

  const api: UIApi = {
    openEnquiry: (ctx = {}) => setEnquiry(ctx),
    openLightbox: (src, cap = '') => setLightbox({ src, cap }),
    openInterior: (typeId, label) => setInterior({ typeId, label }),
    openTypeModal: (typeId) => setTypeModal(typeId),
    findIn3D: (typeId) => { setTypeModal(null); setEnquiry(null); find3dRef.current(typeId); },
    flyVerse: (id) => flyVerseRef.current(id),
    registerExplorer: (fns) => { find3dRef.current = fns.findIn3D; flyVerseRef.current = fns.flyVerse; },
  };

  return (
    <Ctx.Provider value={api}>
      {children}

      {enquiry && (
        <div className="modal modal-form" onMouseDown={(e) => { if (e.target === e.currentTarget) setEnquiry(null); }}>
          <div className="modal-backdrop" onClick={() => setEnquiry(null)} />
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" onClick={() => setEnquiry(null)} aria-label="Close">×</button>
            <EnquiryForm ctx={enquiry} variant="modal" />
          </div>
        </div>
      )}

      {typeModal && (
        <div className="modal modal-wide" onMouseDown={(e) => { if (e.target === e.currentTarget) setTypeModal(null); }}>
          <div className="modal-backdrop" onClick={() => setTypeModal(null)} />
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" onClick={() => setTypeModal(null)} aria-label="Close">×</button>
            <UnitTypeModal typeId={typeModal} />
          </div>
        </div>
      )}

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <button className="modal-close" aria-label="Close">×</button>
          <img src={lightbox.src} alt={lightbox.cap} onClick={(e) => e.stopPropagation()} />
          <p className="lightbox-cap">{lightbox.cap}</p>
        </div>
      )}

      {interior && <InteriorViewer typeId={interior.typeId} label={interior.label} onClose={() => setInterior(null)} />}
    </Ctx.Provider>
  );
}
