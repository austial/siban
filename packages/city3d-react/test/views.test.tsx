import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { testBuilding } from './fixtures';

// the WebGL explorer can't run in happy-dom: a stand-in records what the view asks of it
const fakeXp = { selectUnit: vi.fn(), selectFloor: vi.fn(), setView: vi.fn(), startTour: vi.fn(), stopTour: vi.fn(), touring: false, basements: false, lifts: false, setPanelOffset: vi.fn(), clearSelection: vi.fn(), dispose: vi.fn(), focus: vi.fn(), flyToVerse: vi.fn(), setBasements: vi.fn(), setLifts: vi.fn(), setTimeOfDay: vi.fn(), setHotspotsVisible: vi.fn() };
vi.mock('@austial/city3d', async (orig) => ({ ...(await orig<object>()), createExplorer: vi.fn(() => fakeXp) }));

const { City3DProvider, ExplorerView, UnitPanel, FloorPanel, FloorPlate, AmenityPanel } = await import('../src/index');

afterEach(cleanup);
const wrap = (ui: React.ReactNode, b = testBuilding(), actions = {}) => render(<City3DProvider building={b} actions={actions}>{ui}</City3DProvider>);

describe('ExplorerView', () => {
  it('shows the intro copy and a floor rail grouped top-down', () => {
    const b = testBuilding({ ui: { intro: { eyebrow: 'Somewhere', title: 'Test', titleEm: 'Tower', lede: 'A lede.' } } });
    const { container } = wrap(<ExplorerView />, b);
    expect(screen.getByText('Somewhere')).toBeTruthy();
    expect(container.querySelector('h1')?.textContent).toBe('TestTower');
    const groups = [...container.querySelectorAll('.rail-group > span')].map((s) => s.textContent);
    expect(groups).toEqual(['Roof', 'Homes', 'Podium', 'Basements']);
    const homes = [...container.querySelectorAll('.rail-group')][1].querySelectorAll('button');
    expect([...homes].map((b) => b.textContent)).toEqual(['4', '3', '2', '1']);
  });

  it('hides the tour, amenities, lifts and city buttons a building does not have', () => {
    wrap(<ExplorerView />);
    expect(screen.queryByText('Take the tour')).toBeNull();
    expect(screen.queryByText('Amenities')).toBeNull();
    expect(screen.queryByText('Lifts')).toBeNull();
    expect(screen.queryByText('City')).toBeNull();
    expect(screen.getByTitle('Basements B1 (B)')).toBeTruthy(); // it has a basement floor
  });

  it('shows them when the building has them, and starts the tour', () => {
    const amen = { id: 'pool', name: 'Pool', tagline: 't', color: '#0af', image: '/i.webp', gallery: [], summary: 's', items: [], hotspot: { x: 5, y: 5, h: 4 }, view: { dx: 10, dy: 10, dz: 10 } };
    const b = testBuilding({ amenities: [amen], tour: ['overview', 'pool'], features: { lifts: true } });
    wrap(<ExplorerView cityTargetId="map" />, b);
    expect(screen.getByText('Amenities')).toBeTruthy();
    expect(screen.getByText('Lifts')).toBeTruthy();
    expect(screen.getByText('City')).toBeTruthy();
    fireEvent.click(screen.getByText('Take the tour'));
    expect(fakeXp.startTour).toHaveBeenCalledWith(['overview', 'pool']);
  });

  it('view buttons follow viewKeys and call setView', () => {
    const b = testBuilding({ views: { home: { pos: [1, 1, 1], target: [0, 0, 0] }, top: { pos: [0, 9, 0], target: [0, 0, 0] } }, viewKeys: ['home', 'top'] });
    wrap(<ExplorerView />, b);
    fireEvent.click(screen.getByTitle('Top view'));
    expect(fakeXp.setView).toHaveBeenCalledWith('top');
  });

  it('onReady exposes findIn3D, which selects a home of that type', async () => {
    vi.useFakeTimers();
    const onReady = vi.fn();
    wrap(<ExplorerView onReady={onReady} />, testBuilding({ defaultFloor: 3 }));
    const api = onReady.mock.calls[0][0];
    api.findIn3D('t1');
    vi.advanceTimersByTime(500);
    expect(fakeXp.selectUnit).toHaveBeenCalledWith('A-301', { fly: true });
    vi.useRealTimers();
  });
});

describe('panels', () => {
  const b = testBuilding({ ui: { priceNote: 'On request', unitNote: 'Indicative.' } });
  const unit = b.units[5];
  it('UnitPanel shows the home and calls the app actions', () => {
    const enquire = vi.fn(), openInterior = vi.fn();
    wrap(<UnitPanel unit={unit} xp={fakeXp as never} />, b, { enquire, openInterior, chatHref: (m: string) => `chat:${m}` });
    expect(screen.getByText(unit.id)).toBeTruthy();
    expect(screen.getByText('On request')).toBeTruthy();
    expect(screen.getByText('Indicative.')).toBeTruthy();
    fireEvent.click(screen.getByText(`Enquire about ${unit.id}`));
    expect(enquire).toHaveBeenCalledWith({ unit: unit.id, typeId: 't1', category: 'one' });
    fireEvent.click(screen.getByText(`View ${unit.id} in 3D`));
    expect(openInterior).toHaveBeenCalledWith('t1', unit.id);
    expect((screen.getByText('WhatsApp the sales team') as HTMLAnchorElement).href).toContain('chat:');
  });

  it('UnitPanel hides buttons whose action the app did not provide', () => {
    wrap(<UnitPanel unit={unit} xp={fakeXp as never} />, b);
    expect(screen.queryByText(`Enquire about ${unit.id}`)).toBeNull();
    expect(screen.queryByText('WhatsApp the sales team')).toBeNull();
  });

  it('FloorPanel lists the homes on a residential floor and its notes', () => {
    const b2 = testBuilding();
    b2.floors.find((f) => f.id === 2)!.notes = { title: 'Typical floor', items: ['Four homes'] };
    const { container } = wrap(<FloorPanel floor={2} xp={fakeXp as never} />, b2);
    expect(screen.getByText('Floor 2')).toBeTruthy();
    expect(screen.getByText('Typical floor')).toBeTruthy();
    expect(container.querySelectorAll('.uchip')).toHaveLength(4);
    expect(screen.getByText('4 × 1 BHK')).toBeTruthy();
    fireEvent.click(container.querySelectorAll('.uchip')[0]);
    expect(fakeXp.selectUnit).toHaveBeenCalled();
  });

  it('FloorPlate draws every home and highlights the selected one', () => {
    const { container } = wrap(<FloorPlate floor={1} selectedId="A-102" onPick={() => {}} />);
    expect(container.querySelectorAll('.fu')).toHaveLength(4);
    expect(container.querySelector('.fu.sel')?.getAttribute('aria-label')).toContain('A-102');
  });

  it('AmenityPanel steps through its gallery', () => {
    const amen = { id: 'pool', name: 'Pool', tagline: 'Swim', color: '#0af', image: '/a.webp', gallery: [{ src: '/a.webp', caption: 'One' }, { src: '/b.webp', caption: 'Two' }], summary: 's', items: ['Lap pool'], hotspot: { x: 5, y: 5, h: 4 }, view: { dx: 1, dy: 1, dz: 1 } };
    wrap(<AmenityPanel verse={amen} />);
    expect(screen.getByText('1 / 2')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Next photo'));
    expect(screen.getByText('2 / 2')).toBeTruthy();
  });

  it('views outside a provider explain what is missing', () => {
    expect(() => render(<FloorPlate floor={1} onPick={() => {}} />)).toThrow(/City3DProvider/);
  });
});
