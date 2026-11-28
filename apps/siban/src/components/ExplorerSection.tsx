import { ExplorerView } from '@austial/city3d-react';
import { useUI } from '../ui/ui';

/** Siban's 3D hero: the shared explorer view, wired to "Find in 3D" and the amenity cards. */
export default function ExplorerSection() {
  const ui = useUI();
  return (
    <ExplorerView
      id="explore"
      cityTargetId="giftcity-map"
      onReady={({ findIn3D, flyToAmenity }) => ui.registerExplorer({ findIn3D, flyVerse: flyToAmenity })}
    />
  );
}
