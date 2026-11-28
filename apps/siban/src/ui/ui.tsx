import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { waLink, type EnquiryContext } from './enquiry';
import EnquiryForm from '../components/EnquiryForm';
import UnitTypeModal from '../components/UnitTypeModal';
import { City3DProvider, DollhouseViewer, Icon, type City3DActions } from '@austial/city3d-react';
import { SIBAN } from '../building/siban';

// enquiry form option for a home category
const INTEREST_FOR: Record<string, string> = { studio: 'Studio', '1bhk': '1 BHK', '2bhk': '2 BHK', '25bhk': '2.5 BHK', ph: 'Duplex penthouse' };

interface Photo { src: string; cap: string }
interface Lightbox { set: Photo[]; i: number }

// Accessible dialog shell: moves focus in on open, keeps Tab inside, and hands focus back on close.
function Dialog({ className = '', onClose, children }: { className?: string; onClose: () => void; children: ReactNode }) {
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const card = cardRef.current!;
    const first = card.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea') || card;
    first.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = [...card.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const a = items[0], z = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === card)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    card.addEventListener('keydown', onKey);
    return () => { card.removeEventListener('keydown', onKey); back?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className={`modal ${className}`}>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1} ref={cardRef}>
        <button className="modal-close" onClick={onClose} aria-label="Close" title="Close (Esc)" />
        {children}
      </div>
    </div>
  );
}
interface InteriorTarget { typeId: string; label?: string }

interface UIApi {
  openEnquiry: (ctx?: EnquiryContext) => void;
  openLightbox: (src: string, cap?: string, set?: Photo[]) => void;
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

  const stepLightbox = (d: number) => setLightbox((lb) => (lb ? { ...lb, i: (lb.i + d + lb.set.length) % lb.set.length } : lb));

  const closeTop = useCallback(() => {
    if (interior) return setInterior(null);
    if (lightbox) return setLightbox(null);
    if (enquiry) return setEnquiry(null);
    if (typeModal) return setTypeModal(null);
  }, [interior, lightbox, enquiry, typeModal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTop();
      else if (lightbox && !interior && lightbox.set.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        stepLightbox(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeTop, lightbox, interior]);

  const api: UIApi = {
    openEnquiry: (ctx = {}) => setEnquiry(ctx),
    openLightbox: (src, cap = '', set) => {
      const list = set && set.length ? set : [{ src, cap }];
      setLightbox({ set: list, i: Math.max(0, list.findIndex((p) => p.src === src)) });
    },
    openInterior: (typeId, label) => setInterior({ typeId, label }),
    openTypeModal: (typeId) => setTypeModal(typeId),
    findIn3D: (typeId) => { setTypeModal(null); setEnquiry(null); find3dRef.current(typeId); },
    flyVerse: (id) => flyVerseRef.current(id),
    registerExplorer: (fns) => { find3dRef.current = fns.findIn3D; flyVerseRef.current = fns.flyVerse; },
  };

  // what the shared 3D views (@austial/city3d-react) ask this site to do
  const c3d = useRef<City3DActions>({}).current;
  c3d.openLightbox = api.openLightbox;
  c3d.openInterior = api.openInterior;
  c3d.enquire = (about) => api.openEnquiry(about.unit ? { unit: about.unit, interest: INTEREST_FOR[about.category ?? ''] } : {});
  c3d.chatHref = waLink;

  return (
    <Ctx.Provider value={api}>
      <City3DProvider building={SIBAN} actions={c3d}>
      {children}

      {enquiry && (
        <Dialog className="modal-form" onClose={() => setEnquiry(null)}>
          <EnquiryForm ctx={enquiry} variant="modal" />
        </Dialog>
      )}

      {typeModal && (
        <Dialog className="modal-wide" onClose={() => setTypeModal(null)}>
          <UnitTypeModal typeId={typeModal} />
        </Dialog>
      )}

      {lightbox && (() => {
        const cur = lightbox.set[lightbox.i];
        const many = lightbox.set.length > 1;
        return (
          <div className="lightbox" role="dialog" aria-modal="true" aria-label={cur.cap || 'Image'} onClick={() => setLightbox(null)}>
            <button className="modal-close" aria-label="Close image" title="Close (Esc)" autoFocus />
            <img key={cur.src} src={cur.src} alt={cur.cap} onClick={(e) => e.stopPropagation()} />
            {many && (
              <>
                <button className="lightbox-nav prev" aria-label="Previous image" title="Previous (←)" onClick={(e) => { e.stopPropagation(); stepLightbox(-1); }}><Icon name="chevronLeft" size={20} /></button>
                <button className="lightbox-nav next" aria-label="Next image" title="Next (→)" onClick={(e) => { e.stopPropagation(); stepLightbox(1); }}><Icon name="chevronRight" size={20} /></button>
              </>
            )}
            <p className="lightbox-cap" onClick={(e) => e.stopPropagation()}>
              {many && <span className="lightbox-count">{lightbox.i + 1} / {lightbox.set.length}</span>}
              {cur.cap}
            </p>
          </div>
        );
      })()}

      {interior && <DollhouseViewer typeId={interior.typeId} label={interior.label} onClose={() => setInterior(null)} />}
      </City3DProvider>
    </Ctx.Provider>
  );
}
