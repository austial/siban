import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { indexBuilding, type Building, type BuildingIndex, type FloorId } from '@austial/city3d';

/** What the shared views ask the app to do. Everything is optional: a missing action hides its button. */
export interface City3DActions {
  /** open an image (or a set of images) full screen */
  openLightbox?(src: string, caption?: string, set?: { src: string; cap: string }[]): void;
  /** open the full-screen dollhouse for a home type (label: the home's id) */
  openInterior?(typeId: string, label?: string): void;
  /** start an enquiry about a home, a floor or an amenity */
  enquire?(about: { unit?: string; typeId?: string; category?: string; floor?: FloorId; amenity?: string }): void;
  /** a WhatsApp (or other chat) link with this message pre-filled */
  chatHref?(message: string): string;
}

interface City3DValue { building: Building; index: BuildingIndex; actions: City3DActions }
const Ctx = createContext<City3DValue | null>(null);

/** Provides the building and the app's actions to every @austial/city3d-react view below it. */
export function City3DProvider({ building, actions = {}, children }: { building: Building; actions?: City3DActions; children: ReactNode }) {
  const index = useMemo(() => indexBuilding(building), [building]);
  const value = useMemo(() => ({ building, index, actions }), [building, index, actions]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCity3D(): City3DValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('@austial/city3d-react views must be inside <City3DProvider>');
  return v;
}
